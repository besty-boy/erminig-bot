#!/usr/bin/env node
import 'dotenv/config';
import { deployCommands } from './src/utils/deployCommands.js';

const result = await deployCommands();
if (!result.success) {
  process.exit(1);
}
