/**
 * Local ESLint rule: iln/explicit-scval-type (#1507)
 *
 * `nativeToScVal(value)` infers the Soroban type from the JS value, so a 32-byte
 * hex hash silently becomes a `String` where the contract expects `BytesN<32>`.
 * Require `{ type }`, or build the value with an `xdr.ScVal` constructor.
 *
 * Booleans are not exempt: the value's type is unknown to the linter, and
 * `xdr.ScVal.scvBool(value)` states the intent just as briefly.
 */

const TARGET = 'nativeToScVal';

function isTargetCallee(callee) {
  if (callee.type === 'Identifier') return callee.name === TARGET;
  return callee.type === 'MemberExpression' && callee.property.name === TARGET;
}

function lacksType(options) {
  if (!options) return true;
  // A variable or call may supply `type`; only an object literal can be checked.
  if (options.type !== 'ObjectExpression') return false;
  return !options.properties.some(
    (property) =>
      property.type === 'SpreadElement' ||
      property.key.name === 'type' ||
      property.key.value === 'type'
  );
}

export const explicitScValType = {
  meta: {
    type: 'problem',
    docs: { description: 'Require an explicit type on nativeToScVal calls. See #1507.' },
    messages: {
      missingType:
        'nativeToScVal needs an explicit { type } (or use an xdr.ScVal constructor): the inferred type may not match the contract ABI.',
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        if (isTargetCallee(node.callee) && lacksType(node.arguments[1])) {
          context.report({ node, messageId: 'missingType' });
        }
      },
    };
  },
};

export default explicitScValType;
