// The memory adapter, held to the shared contract.

import { runContract } from './contract.js'
import { createMemoryStore } from './memory.js'

runContract(() => createMemoryStore(), { label: 'memory' })
