const jwt = require("jsonwebtoken");
const config = require("../config/db.config.js");
const { runWithEntity } = require("../services/entityContext");

const verifyToken = function(req, res, next) {
  // The token is expected in the Authorization header as: Bearer <token>
  const authHeader = req.headers["authorization"];

  if (!authHeader) {
    return res.status(401).send({ message: "No token provided. Access denied." });
  }

  // Split "Bearer <token>" and take the second part
  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).send({ message: "Malformed token. Access denied." });
  }

  jwt.verify(token, config.JWT_SECRET, function(err, decoded) {
    if (err) {
      return res.status(401).send({ message: "Invalid or expired token. Please log in again." });
    }
    // Attach the decoded user info to the request for use in controllers
    req.userId = decoded.userId;
    req.username = decoded.username;
    req.isAdmin = decoded.admin === true || Number(decoded.admin) === 1;
    req.isSparkles = decoded.sparkles === true || Number(decoded.sparkles) === 1;
    req.entityAccess = Array.isArray(decoded.entityAccess)
      ? decoded.entityAccess.filter((entity) => ["kl", "nnc"].includes(entity))
      : [];
    next();
  });
};

const verifyAdmin = function(req, res, next) {
  if (!req.isAdmin) {
    return res.status(403).send({ message: "Administrator access required." });
  }

  next();
};

const verifySparkles = function(req, res, next) {
  if (!req.isAdmin && !req.isSparkles) {
    return res.status(403).send({ message: "Sparkles access required." });
  }
  if (req.entity && req.entity !== "kl") {
    return res.status(403).send({
      message: "Saloon is available only in the KL entity.",
    });
  }

  next();
};

const verifyEntityAccess = function(req, res, next) {
  const requestedEntity = String(
    req.headers["x-entity"] || req.query.entity || "",
  ).toLowerCase();
  const allowedEntities = req.isAdmin
    ? ["kl", "nnc"]
    : [
        ...new Set([
          ...req.entityAccess,
          ...(req.isSparkles ? ["kl"] : []),
        ]),
      ];
  const entity =
    requestedEntity ||
    (req.isAdmin ? "kl" : allowedEntities.length === 1 ? allowedEntities[0] : "");

  if (!["kl", "nnc"].includes(entity)) {
    return res.status(400).send({ message: "Choose a valid business entity." });
  }
  if (!allowedEntities.includes(entity)) {
    return res.status(403).send({ message: "You do not have access to this entity." });
  }

  req.entity = entity;
  runWithEntity(entity, next);
};

module.exports = {
  verifyToken,
  verifyAdmin,
  verifySparkles,
  verifyEntityAccess,
};
