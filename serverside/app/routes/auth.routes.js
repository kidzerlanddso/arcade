module.exports = (app) => {
  const auth = require("../controllers/auth.controller");
  const { verifyToken, verifyAdmin } = require("../middleware/authJwt.js");

  app.post("/auth/register", auth.register);
  app.post("/auth/RegisterAdmin", verifyToken, verifyAdmin, auth.RegisterAdmin);
  app.post("/auth/login", auth.login);
  app.post("/auth/forgot-password", auth.forgotPassword);
  app.post("/auth/reset-password", verifyToken, auth.resetPassword);
  app.post("/auth/refresh", auth.refresh);
  app.post("/auth/logout", auth.logout);
  app.get(
    "/auth/membership-requests",
    verifyToken,
    verifyAdmin,
    auth.getMembershipRequests,
  );
  app.get("/admin", verifyToken, verifyAdmin, auth.getAdmins);
  app.get("/auth/entity-users", verifyToken, verifyAdmin, auth.getEntityAccessUsers);
  app.post("/auth/entity-users", verifyToken, verifyAdmin, auth.createManagedUser);
  app.put("/auth/entity-users/:id", verifyToken, verifyAdmin, auth.setManagedUserAccess);
  // app.get("/data/dynamicdata", verifyToken, verifyAdmin, auth.getDynamicData);
  // app.post("/data/addExpertise", verifyToken, verifyAdmin, auth.addExpertise);
  // app.delete("/data/dynamicdata/:name", verifyToken, verifyAdmin, auth.deleteDynamicData);
  app.patch("/auth/user/enable-email", verifyToken, auth.updateEnableEmail);
  app.patch(
    "/auth/user/:id/disable",
    verifyToken,
    verifyAdmin,
    auth.disableUser,
  );
  app.put(
    "/auth/membership-requests/:id/approve",
    verifyToken,
    verifyAdmin,
    auth.approveMembershipRequest,
  );
  app.put(
    "/auth/membership-requests/:id/decline",
    verifyToken,
    verifyAdmin,
    auth.declineMembershipRequest,
  );
  app.put(
    "/auth/membership-requests/bulk-approve",
    verifyToken,
    verifyAdmin,
    auth.approveMembershipRequests,
  );
  app.get(
    "/auth/membership-requests/pending-requests",
    verifyToken,
    verifyAdmin,
    auth.getPendingMembershipRequests,
  );
};
