module.exports = (app) => {
  const controller = require("../controllers/arcadeCustomer.controller.js");
  const {
    verifyToken,
    verifySparkles,
    verifyEntityAccess,
  } = require("../middleware/authJwt.js");
  const requireEntityAccess = [verifyToken, verifyEntityAccess];

  app.get("/arcade/dashboard/stats", ...requireEntityAccess, controller.getDashboardStats);
  app.get("/arcade/customers", ...requireEntityAccess, controller.getCustomers);
  app.get("/arcade/customers/:id", ...requireEntityAccess, controller.getCustomerById);
  app.post("/arcade/customers", ...requireEntityAccess, controller.createCustomer);
  app.put("/arcade/customers/:id", ...requireEntityAccess, controller.updateCustomer);
  app.delete("/arcade/customers/:id", ...requireEntityAccess, controller.deleteCustomer);

  app.post("/arcade/customers/:customerId/contacts", ...requireEntityAccess, controller.createContact);
  app.put("/arcade/contacts/:id", ...requireEntityAccess, controller.updateContact);
  app.delete("/arcade/contacts/:id", ...requireEntityAccess, controller.deleteContact);

  app.post("/arcade/fees", ...requireEntityAccess, controller.createFee);
  app.post("/arcade/fees/generate-monthly", ...requireEntityAccess, controller.generateMonthlyFees);
  app.put("/arcade/fees/:id", ...requireEntityAccess, controller.updateFee);
  app.delete("/arcade/fees/:id", ...requireEntityAccess, controller.deleteFee);

  app.post("/arcade/payments", ...requireEntityAccess, controller.createPayment);
  app.put("/arcade/payments/:id", ...requireEntityAccess, controller.updatePayment);
  app.delete("/arcade/payments/:id", ...requireEntityAccess, controller.deletePayment);
  app.get("/arcade/payments/report", ...requireEntityAccess, controller.getPaymentReport);
  app.post("/arcade/hourly-fee-payments", ...requireEntityAccess, controller.createHourlyFeePayment);
  app.get("/arcade/sparkles/daily-payments", verifyToken, verifyEntityAccess, verifySparkles, controller.getSparklesDailyPayments);
  app.post("/arcade/sparkles/daily-payments", verifyToken, verifyEntityAccess, verifySparkles, controller.createSparklesDailyPayment);
  app.put("/arcade/sparkles/daily-payments/:id", verifyToken, verifyEntityAccess, verifySparkles, controller.updateSparklesDailyPayment);
  app.delete("/arcade/sparkles/daily-payments/:id", verifyToken, verifyEntityAccess, verifySparkles, controller.deleteSparklesDailyPayment);
};
