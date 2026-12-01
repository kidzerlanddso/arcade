module.exports = (app) => {
  const controller = require("../controllers/arcadePayables.controller.js");
  const { verifyToken, verifyEntityAccess } = require("../middleware/authJwt.js");

  app.get(
    "/arcade/payables",
    verifyToken,
    verifyEntityAccess,
    controller.getMonthlyPayables,
  );
  app.post(
    "/arcade/payables/expenses",
    verifyToken,
    verifyEntityAccess,
    controller.createExpense,
  );
  app.put(
    "/arcade/payables/expenses/:id",
    verifyToken,
    verifyEntityAccess,
    controller.updateExpense,
  );
  app.delete(
    "/arcade/payables/expenses/:id",
    verifyToken,
    verifyEntityAccess,
    controller.deleteExpense,
  );
};
