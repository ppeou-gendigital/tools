import { join } from 'node:path'
import { AEM_SDK_DIR, HOME, ROOT } from './config.mjs'

const authorDir = join(AEM_SDK_DIR, 'author')
const publishDir = join(AEM_SDK_DIR, 'publish')

// `category` is the only thing the dashboard's type filter reads. The head's
// options are derived from these strings, so regrouping the board is an edit
// here, never a UI change. A widget without one falls back to "Other".

// Two AEM instances, started exactly the way ~/aem/sdk/README.md documents.
// If your SDK lives elsewhere, set AEM_SDK_DIR (see README).
export const serviceActions = [
  {
    id: 'aem-author',
    label: 'AEM Author',
    category: 'AEM',
    port: 4502,
    url: 'http://localhost:4502',
    readyUrl: 'http://localhost:4502/libs/granite/core/content/login.html',
    cwd: authorDir,
    startCmd: [join(AEM_SDK_DIR, 'start-author.sh')],
    processMatch: 'aem-author-p450[0-9]\\.jar',
    pidFile: join(authorDir, 'crx-quickstart', 'conf', 'cq.pid'),
    errorLog: join(authorDir, 'crx-quickstart', 'logs', 'error.log'),
    startTimeoutMs: 900_000,
    stopTimeoutMs: 120_000,
    links: [
      { label: 'AEM', href: 'http://localhost:4502' },
      { label: 'CRX/DE', href: 'http://localhost:4502/crx/de' },
      { label: 'Console', href: 'http://localhost:4502/system/console' },
    ],
  },
  {
    id: 'aem-publish',
    label: 'AEM Publish',
    category: 'AEM',
    port: 4503,
    url: 'http://localhost:4503',
    readyUrl: 'http://localhost:4503/libs/granite/core/content/login.html',
    cwd: publishDir,
    // The publish copy of crx-quickstart/bin/start still defaults to port 4502
    // and runmode author, so the SDK's own script is the correct entry point.
    startCmd: [join(AEM_SDK_DIR, 'start-publish.sh')],
    processMatch: 'aem-publish-p450[0-9]\\.jar',
    errorLog: join(publishDir, 'crx-quickstart', 'logs', 'error.log'),
    startTimeoutMs: 900_000,
    stopTimeoutMs: 120_000,
    links: [
      { label: 'AEM', href: 'http://localhost:4503' },
      { label: 'CRX/DE', href: 'http://localhost:4503/crx/de' },
    ],
  },
]

// Browsers that need web security off for local work. `open` starts them and
// returns; the launcher module watches the real process and its argv, so a row
// can say whether the flag is actually applied rather than just "started".
export const launcherActions = [
  {
    id: 'chrome-dev',
    label: 'Chrome Dev',
    category: 'Browsers',
    profile: `~/tmp/chrome_dev`,
    flag: '--disable-web-security',
    quitNote:
      'Quits the dev Chrome window. The profile in ~/tmp/chrome_dev is kept, so its cookies and logins survive.',
    relaunchNote:
      'Quits the dev Chrome, then starts it again with --disable-web-security. The same profile is reused.',
    pattern:
      '^/Applications/Google Chrome\\.app/Contents/MacOS/Google Chrome .*--user-data-dir=[^ ]*/tmp/chrome_dev( |$)',
    launch: [
      '/usr/bin/open',
      '-na',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '--args',
      `--user-data-dir=${join(HOME, 'tmp', 'chrome_dev')}`,
      '--disable-web-security',
    ],
  },
  {
    id: 'opera',
    label: 'Opera',
    category: 'Browsers',
    profile: 'main profile',
    flag: '--disable-web-security',
    quitNote:
      'Quits Opera. Tabs are normally restored the next time it starts.',
    relaunchNote:
      'Quits Opera, then starts it again with --disable-web-security. Tabs are normally restored; web security stays off in your real profile until you quit.',
    pattern: '^/Applications/Opera\\.app/Contents/MacOS/Opera( |$)',
    launch: ['/usr/bin/open', '-a', 'Opera', '--args', '--disable-web-security'],
  },
]

// Values become argv elements, never a shell string: `spawn` runs with
// shell: false, so the only way to change a command is through a declared
// parameter. Add real ETL scripts here and delete the demo.
export const jobActions = [
  {
    id: 'demo-etl',
    label: 'Run ETL (demo)',
    category: 'Actions',
    description:
      'Example job that exercises every field type. Replace it with your own scripts in server/actions.mjs.',
    bin: join(ROOT, 'scripts', 'demo-etl.sh'),
    cwd: ROOT,
    timeoutMs: 10 * 60_000,
    params: [
      {
        name: 'env',
        label: 'Environment',
        type: 'select',
        options: [
          { value: 'dev', label: 'dev' },
          { value: 'stage', label: 'stage' },
        ],
        default: 'dev',
      },
      { name: 'date', label: 'Run date', type: 'date', required: true },
      { name: 'rows', label: 'Rows', type: 'number', default: 500, min: 1, max: 5000 },
      { name: 'dryRun', label: 'Dry run', type: 'bool', default: true },
    ],
    args: (values) => [
      '--env',
      values.env,
      '--date',
      values.date,
      '--rows',
      String(values.rows ?? 500),
      ...(values.dryRun ? ['--dry-run'] : []),
    ],
  },
]
