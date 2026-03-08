/**
 * @deprecated This module is now a re-export shim. Import from './tool-registry.js' instead.
 */
export {
  type ToolRequirement,
  type ToolBundle as SourceDefinition,
  type ToolBundleName as SourceName,
  TOOL_REGISTRY as SOURCES_REGISTRY,
  listBundles as listSources,
  getBundle as getSource,
  getAvailableBundles as getAvailableSources,
  getBundleDefinitions as getSourceDefinitions,
  countMatchingTools,
  checkBundleRequirements as checkSourceRequirements,
} from './tool-registry.js';
