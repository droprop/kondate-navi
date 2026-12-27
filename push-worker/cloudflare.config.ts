import {
  bindings,
  defineConfig,
  defineWorker,
  triggers,
  type InferEnv,
  type UnwrapConfig,
} from 'cf/config';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

export const pushWorker = defineWorker({
  name: 'kondate-push',
  entrypoint,
  compatibilityDate: '2026-12-27',
  compatibilityFlags: ['nodejs_compat'],
  observability: {
    enabled: true,
    logs: {
      enabled: true,
      headSamplingRate: 1,
    },
    traces: {
      enabled: true,
      headSamplingRate: 0.1,
    },
  },
  triggers: [
    // 毎日 07:00 JST（22:00 UTC）: 朝のお箸＆今日の献立通知（給食休止日は自動スキップ）
    triggers.scheduled({ schedule: '0 22 * * *' }),
    // 毎日 16:00 JST（07:00 UTC）: 夕方の昼ふりかえり＋明日のお箸予告（給食休止日は自動スキップ）
    triggers.scheduled({ schedule: '0 7 * * *' }),
  ],
  env: {
    DB: bindings.d1({
      id: '84e5979b-025e-4260-a3ea-eca6244928ed',
      name: 'kondate-push-db',
    }),
    MENU_BASE_URL: bindings.text('https://kondateboard.rndesk.day/data'),
    ALLOWED_ORIGINS: bindings.text('https://kondateboard.rndesk.day,http://localhost:3000'),
    VAPID_PUBLIC_KEY: bindings.text(
      'BFijnJCb481w6mpwnyPStImjwsCEYwHuk1NAfXRFyCJQQgfJ6A6Nn6S-Dbgh2Ft5ee_xePr0nCDZBjMbUFeXkok'
    ),
    VAPID_SUBJECT: bindings.text('mailto:kondateboard@rndesk.day'),
    VAPID_PRIVATE_KEY: bindings.secret(),
  },
});

export type WorkerEnv = InferEnv<UnwrapConfig<typeof pushWorker>>;

export default defineConfig({
  accountId: '39eb6e0fac9488f55ca890db9f9e35de',
  worker: pushWorker,
});
