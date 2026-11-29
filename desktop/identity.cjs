const path = require('node:path');

const PRODUCT_NAME = '应象';
const LEGACY_PRODUCT_NAME = 'AI Infinite Canvas';
const USER_DATA_DIRECTORY_NAME = LEGACY_PRODUCT_NAME;

function resolveUserDataDirectory(appDataDirectory) {
  return path.join(appDataDirectory, USER_DATA_DIRECTORY_NAME);
}

module.exports = { PRODUCT_NAME, LEGACY_PRODUCT_NAME, USER_DATA_DIRECTORY_NAME, resolveUserDataDirectory };
