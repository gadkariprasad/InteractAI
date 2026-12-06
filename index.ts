import { config } from '../../config/env.js';
import { DemoRepository } from './demoRepository.js';
import type { DataRepository } from './repository.types.js';
import { SupabaseRepository } from './supabaseRepository.js';

export const demoRepository = new DemoRepository();

export function getRepositoryForRequest(accessToken?: string): DataRepository {
  if (config.supabaseConfigured && accessToken && !accessToken.startsWith('demo_')) {
    return new SupabaseRepository(accessToken);
  }
  return demoRepository;
}
