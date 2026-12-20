import { RuleTester } from 'eslint';
import { explicitScValType } from '../eslint-rules/explicit-scval-type.mjs';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

const errors = [{ messageId: 'missingType' }];

ruleTester.run('explicit-scval-type', explicitScValType, {
  valid: [
    "nativeToScVal(id, { type: 'u64' });",
    "nativeToScVal(id, { 'type': 'u64' });",
    'nativeToScVal(value, options);',
    'nativeToScVal(value, { ...options });',
    'xdr.ScVal.scvBool(flag);',
    'otherConversion(value);',
  ],
  invalid: [
    { code: 'nativeToScVal(str);', errors },
    { code: 'nativeToScVal(true);', errors },
    { code: 'nativeToScVal(value, {});', errors },
    { code: 'nativeToScVal(value, { kind: 1 });', errors },
    { code: 'sdk.nativeToScVal(value);', errors },
  ],
});
