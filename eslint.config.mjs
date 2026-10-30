import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
export default tseslint.config(
  { ignores:['node_modules/**','**/dist/**','**/.expo/**','scratch/**','docs/**','supabase/functions/**','**/nativewind-env.d.ts'] },
  {
    files:['apps/mobile/**/*.{ts,tsx}'],
    languageOptions:{parser:tseslint.parser,parserOptions:{ecmaFeatures:{jsx:true}}},
    plugins:{'react-hooks':hooks},
    rules:{'react-hooks/rules-of-hooks':'error'}
  }
);
