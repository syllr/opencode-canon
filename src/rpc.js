// RPC contract exposed by the server plugin for the GUI panel.
// State lives in server ctx.storage; this only carries reads/writes.

const emptyInput = { type: 'object', properties: {}, additionalProperties: false };
const storageError = {
  type: 'object',
  properties: {},
  additionalProperties: false,
};
const stateOutput = {
  type: 'object',
  properties: {
    enabled: { type: 'boolean' },
    mode: { type: 'string', enum: ['none', 'lean', 'grill'] },
  },
  required: ['enabled', 'mode'],
  additionalProperties: false,
};
const notifySlowContractOutput = {
  type: 'object',
  properties: {
    sent: { type: 'boolean' },
  },
  required: ['sent'],
  additionalProperties: false,
};

export const ScaffoldRpc = {
  id: 'opencode-canon',
  methods: {
    getState: {
      input: emptyInput,
      output: stateOutput,
      errors: {},
    },
    setEnabled: {
      input: {
        type: 'object',
        properties: { enabled: { type: 'boolean' } },
        required: ['enabled'],
        additionalProperties: false,
      },
      output: stateOutput,
      errors: { storage_unavailable: storageError },
    },
    setMode: {
      input: {
        type: 'object',
        properties: { mode: { type: 'string', enum: ['none', 'lean', 'grill'] } },
        required: ['mode'],
        additionalProperties: false,
      },
      output: stateOutput,
      errors: {
        invalid_mode: {
          type: 'object',
          properties: { mode: { type: 'string' } },
          required: ['mode'],
          additionalProperties: false,
        },
        storage_unavailable: storageError,
      },
    },
    notifySlowContract: {
      input: {
        type: 'object',
        properties: {
          sessionID: { type: 'string' },
          directory: { type: 'string' },
          elapsedMs: { type: 'number' },
          stage: { type: 'string' },
        },
        required: ['sessionID', 'directory', 'elapsedMs', 'stage'],
        additionalProperties: false,
      },
      output: notifySlowContractOutput,
      errors: {},
    },
  },
  events: {},
};
