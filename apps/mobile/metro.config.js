// Monorepo-aware Metro config: watch workspace packages and map NodeNext ".js" specifiers to ".ts" sources.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const config = getDefaultConfig(__dirname);
config.watchFolders = [root];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules'), path.resolve(root, 'node_modules')];
const base = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) => {
  if (name.startsWith('.') && name.endsWith('.js') && ctx.originModulePath.includes(`${path.sep}packages${path.sep}`)) {
    try { return ctx.resolveRequest(ctx, name.slice(0, -3) + '.ts', platform); } catch {}
  }
  return (base ?? ctx.resolveRequest)(ctx, name, platform);
};
module.exports = config;
