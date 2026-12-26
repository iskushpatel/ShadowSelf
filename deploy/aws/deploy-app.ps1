param(
    [string]$Image = ':shadowself-web.app.latest',
    [string]$Region = 'ap-southeast-2',
    [string]$Model = 'openai/gpt-oss-20b',
    [string]$BootstrapUrl = ''
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$settings = @{}
Get-Content (Join-Path $projectRoot '.env') | ForEach-Object {
    if ($_ -match '^([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
        $settings[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
}

$databaseJson = aws lightsail get-relational-database --relational-database-name shadowself-db --region $Region --output json --no-cli-pager
if ($LASTEXITCODE -ne 0) { throw 'Could not read database details.' }
$database = ($databaseJson | ConvertFrom-Json).relationalDatabase
$password = aws lightsail get-relational-database-master-user-password --relational-database-name shadowself-db --region $Region --query masterUserPassword --output text --no-cli-pager
if ($LASTEXITCODE -ne 0) { throw 'Could not read database connection details.' }
$url = aws lightsail get-container-services --service-name shadowself-web --region $Region --query 'containerServices[0].url' --output text --no-cli-pager
if ($LASTEXITCODE -ne 0) { throw 'Could not read service URL.' }

$user = [Uri]::EscapeDataString($database.masterUsername)
$encodedPassword = [Uri]::EscapeDataString($password.Trim())
$endpoint = $database.masterEndpoint
$runtime = @{
    DATABASE_URL = "postgresql+asyncpg://${user}:${encodedPassword}@$($endpoint.address):$($endpoint.port)/shadowself"
    PUBLIC_BASE_URL = $url.TrimEnd('/')
    PORT = '8000'
    LANGSMITH_TRACING = 'false'
}
foreach ($name in @('GROQ_API_KEY','GROQ_MODEL','GITHUB_TOKEN','GOOGLE_OAUTH_CLIENT_ID','GOOGLE_OAUTH_CLIENT_SECRET','OAUTH_STATE_SECRET')) {
    if ($settings.ContainsKey($name) -and $settings[$name]) { $runtime[$name] = $settings[$name] }
}
if (-not $runtime.ContainsKey('GROQ_API_KEY')) { throw 'GROQ_API_KEY is required for analysis.' }
if ($Model) { $runtime.GROQ_MODEL = $Model }

$deployment = @{
    serviceName = 'shadowself-web'
    containers = @{ app = @{ image = $Image; environment = $runtime; ports = @{ '8000' = 'HTTP' } } }
    publicEndpoint = @{ containerName = 'app'; containerPort = 8000; healthCheck = @{ path = '/health' } }
}
if ($BootstrapUrl) {
    $bootstrap = @'
import io, os, subprocess, sys, urllib.request, zipfile
with urllib.request.urlopen(os.environ['BOOTSTRAP_URL']) as response:
    archive = response.read()
os.makedirs('/app', exist_ok=True)
zipfile.ZipFile(io.BytesIO(archive)).extractall('/app')
subprocess.check_call([sys.executable, '-m', 'pip', 'install', '--no-cache-dir', '-r', '/app/requirements.txt'])
os.chdir('/app')
os.execv(sys.executable, [sys.executable, '-m', 'uvicorn', 'main:app', '--host', '0.0.0.0', '--port', '8000'])
'@
    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($bootstrap))
    $deployment.containers.app.command = @('python', '-c', "import base64;exec(base64.b64decode('$encoded'))")
    $deployment.containers.app.environment.BOOTSTRAP_URL = $BootstrapUrl
    $deployment.publicEndpoint.healthCheck.intervalSeconds = 30
    $deployment.publicEndpoint.healthCheck.timeoutSeconds = 20
    $deployment.publicEndpoint.healthCheck.unhealthyThreshold = 10
}
$temporaryFile = [IO.Path]::GetTempFileName()
try {
    [IO.File]::WriteAllText($temporaryFile, ($deployment | ConvertTo-Json -Depth 10), [Text.UTF8Encoding]::new($false))
    aws lightsail create-container-service-deployment --region $Region --cli-input-json "file://$temporaryFile" --query 'containerService.nextDeployment.state' --output text --no-cli-pager
    if ($LASTEXITCODE -ne 0) { throw 'Lightsail deployment failed.' }
} finally {
    Remove-Item -LiteralPath $temporaryFile -ErrorAction SilentlyContinue
}
