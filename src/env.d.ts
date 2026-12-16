/// <reference types="astro/client" />
import type { AdminSession } from './lib/server/auth';

declare global {
  namespace App {
    interface Locals {
      admin?: AdminSession;
      nonce?: string;
    }
  }
}
export {};
