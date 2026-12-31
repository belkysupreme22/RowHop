import {randomBytes} from 'node:crypto'
import {writeFileSync} from 'node:fs'
const secret=()=>randomBytes(32).toString('hex')
writeFileSync('.env',`DB_PASSWORD=${secret()}
AUTH_SECRET=${secret()}
STAFF_SECRET=${secret()}
INVITE_TOKEN=${secret()}
ORIGIN=http://127.0.0.1:4810
`,{flag:'wx',mode:0o600})
