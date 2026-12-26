# AWS deployment

The deployment uses Amazon Lightsail in Sydney (`ap-southeast-2`). The React app and FastAPI API run in one container. Lightsail provides the HTTPS endpoint, and a managed PostgreSQL database uses the existing data model. CloudFormation manages the base resources in `lightsail.yaml`.

Live site [ShadowSelf](https://shadowself-web.3hp22d1nwrf20.ap-southeast-2.cs.amazonlightsail.com/). The `shadowself` stack, `shadowself-web` service and `shadowself-db` database are deployed. Manual ingestion, analysis, profile and history were verified with synthetic text.

## Monthly budget

| Resource | Plan | Base cost |
| --- | --- | ---: |
| Lightsail container | Small, one node, 1 GB RAM | $15 |
| Lightsail PostgreSQL | Small, 2 GB, standard availability | $30 |
| Total | Before usage charges | $45 |

The $75 target leaves $30 for transfer overages, snapshots, taxes and other usage. AWS charges can exceed the target. External AI provider charges are separate. Check the [Lightsail pricing page](https://aws.amazon.com/lightsail/pricing/) before deployment. The container size is an initial assumption and should be adjusted after measuring memory use during analysis.

## Deployment sequence

1. Build the compact web image from the repository root with `docker build --platform linux/amd64 --provenance=false -f deploy/aws/Dockerfile -t shadowself:compact .`.
2. For a new environment, create the base stack with `aws cloudformation deploy --region ap-southeast-2 --stack-name shadowself --template-file deploy/aws/lightsail.yaml`. This starts monthly charges. The database is retained if the stack is deleted.
3. Install the [Lightsail Control plugin](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-install-software.html) and register the image with `aws lightsail push-container-image --region ap-southeast-2 --service-name shadowself-web --label web --image shadowself:compact`.
4. Deploy the registered image using `./deploy/aws/deploy-app.ps1 -Image ':shadowself-web.web.1'`. Substitute the version printed in step 3. The script reads the local `.env`, sets the database connection and public URL, and defaults to the verified `openai/gpt-oss-20b` model. Use `-Model` to select another available model.
5. Check `/health` and exercise ingestion, analysis and history with synthetic text. Gmail requires the deployed OAuth callback to be registered with Google.

The compact image omits browser-based scraping dependencies. Existing local data has not been migrated. For an existing database, back it up and restore it to the new PostgreSQL instance before switching users. Verify the restored data and retain the original backup through the rollback period.
