const { AsyncLocalStorage } = require("node:async_hooks");

const entityStorage = new AsyncLocalStorage();

const runWithEntity = (entity, next) => entityStorage.run(entity, next);
const getCurrentEntity = () => entityStorage.getStore() || "kl";

module.exports = { runWithEntity, getCurrentEntity };
