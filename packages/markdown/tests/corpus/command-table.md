Every command, with the version that added it:

| Command | What it does | Since |
| :------ | :----------- | ----: |
| `init` | Creates a project in the current folder | 1.0 |
| `build` | Builds the project for production | 1.0 |
| `dev` | Starts the development server | 1.0 |
| `test` | Runs the tests once | 1.0 |
| `test --watch` | Runs the tests again on every change | 1.2 |
| `lint` | Checks the code style | 1.1 |
| `lint --fix` | Fixes what it can | 1.1 |
| `format` | Formats every file | 1.3 |
| `preview` | Serves the production build | 1.4 |
| `deploy` | Uploads the build to the **default** target | 2.0 |
| `deploy --dry-run` | Shows what `deploy` would upload | 2.0 |
| `env list` | Lists the environment variables | 2.1 |
| `env set` | Sets a variable for *one* environment | 2.1 |
| `logs` | Streams the logs of the running app | 2.2 |
| `logs --since 1h` | Shows the last hour of logs | 2.2 |
| `db migrate` | Applies pending migrations | 2.3 |
| `db rollback` | Reverts the last migration | 2.3 |
| `db seed` | Fills the database with sample data | 2.3 |
| `cache clear` | Empties the build cache | 2.4 |
| `doctor` | Checks the setup and [reports problems](https://example.com/doctor) | 2.5 |
| `upgrade` | Moves the project to the latest version | 3.0 |
| `help` | Shows the help for a command | 1.0 |

Run `help` with a command's name for its options.
