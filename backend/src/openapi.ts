import { writeFile } from 'node:fs/promises'
import { spec } from './spec'
await writeFile('openapi.json', JSON.stringify(spec, null, 2) + '\n')
