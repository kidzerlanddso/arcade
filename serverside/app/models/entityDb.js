const pool = require("./db");
const { getCurrentEntity } = require("../services/entityContext");

const entityTableNames = [
  "arcade_customers",
  "arcade_customer_contacts",
  "arcade_fees",
  "arcade_fee_generation_exclusions",
  "arcade_payments",
  "arcade_payment_allocations",
  "arcade_hourly_fee_payments",
  "arcade_payable_expenses",
];

const mapEntityTables = (sql) => {
  if (getCurrentEntity() !== "nnc" || typeof sql !== "string") return sql;
  return entityTableNames.reduce(
    (mappedSql, tableName) =>
      mappedSql.replaceAll(
        tableName,
        `nnc_${tableName.slice("arcade_".length)}`,
      ),
    sql,
  );
};

const wrapClient = (client) =>
  new Proxy(client, {
    get(target, property) {
      if (property === "query") {
        return (sql, ...args) => target.query(mapEntityTables(sql), ...args);
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

module.exports = new Proxy(pool, {
  get(target, property) {
    if (property === "query") {
      return (sql, ...args) => target.query(mapEntityTables(sql), ...args);
    }
    if (property === "connect") {
      return async (...args) => wrapClient(await target.connect(...args));
    }
    const value = Reflect.get(target, property, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});
