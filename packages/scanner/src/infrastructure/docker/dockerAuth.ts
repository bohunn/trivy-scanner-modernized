/**
 * Docker registry authentication client
 */

import { spawn } from 'child_process';
import { validateRegistry } from '../../validators';
import logger from '../../utils/logger';

/**
 * Handles Docker registry authentication
 */
export class DockerAuthClient {
  /**
   * Logs into a Docker registry using password-stdin for security
   */
  async login(registry: string, username: string, password: string): Promise<void> {
    const validatedRegistry = validateRegistry(registry);
    logger.info(`Setting up registry authentication for "${validatedRegistry}"`);

    return new Promise((resolve, reject) => {
      const child = spawn('docker', [
        'login',
        '--username',
        username,
        '--password-stdin',
        validatedRegistry,
      ]);

      let stderr = '';
      let stdout = '';

      if (child.stdin) {
        child.stdin.write(password);
        child.stdin.end();
      }

      if (child.stderr) {
        child.stderr.on('data', data => {
          stderr += data.toString();
        });
      }

      if (child.stdout) {
        child.stdout.on('data', data => {
          stdout += data.toString();
        });
      }

      child.on('close', code => {
        if (code === 0) {
          logger.info(`Successfully authenticated with ${validatedRegistry}`);
          resolve();
        } else {
          const errorMsg = stderr.trim() || stdout.trim();
          logger.error(`Registry authentication failed for ${validatedRegistry}: code ${code}`);
          if (stderr) logger.error(`Registry auth stderr: ${stderr.trim()}`);
          if (stdout) logger.error(`Registry auth stdout: ${stdout.trim()}`);
          reject(new Error(`Registry authentication failed with code ${code}: ${errorMsg}`));
        }
      });

      child.on('error', error => {
        logger.error(`Failed to spawn docker login for ${validatedRegistry}:`, error);
        reject(error);
      });
    });
  }
}
