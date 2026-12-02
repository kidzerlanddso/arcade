const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/user.model");
const Profile = require("../models/profile.model");
const config = require("../config/db.config.js");
const {
  sendMembershipRequestEmail,
  sendTemporaryPasswordEmail,
} = require("../services/membershipEmail.service");

const parsePathwayPayload = (pathway) => {
  const isStudying = pathway?.type === "studying";
  const isWorking = pathway?.type === "working";

  if (!isStudying && !isWorking) {
    return {
      error: "Please select whether you are currently studying or working.",
    };
  }

  const pathwayData = isStudying
    ? {
        type: "studying",
        institution: String(pathway.institution || "").trim(),
        qualification: String(pathway.qualification || "").trim(),
        field_of_study: String(pathway.field_of_study || "").trim(),
        start_date: pathway.start_date || null,
      }
    : {
        type: "working",
        company: String(pathway.company || "").trim(),
        job_title: String(pathway.job_title || "").trim(),
        start_date: pathway.start_date || null,
      };

  const requiredPathwayFields = isStudying
    ? [
        pathwayData.institution,
        pathwayData.qualification,
        pathwayData.field_of_study,
        pathwayData.start_date,
      ]
    : [pathwayData.company, pathwayData.job_title, pathwayData.start_date];

  if (requiredPathwayFields.some((value) => !value)) {
    return {
      error: "Please complete all current situation fields before signing up.",
    };
  }

  return { pathwayData };
};

const sendAuthTokens = (res, user) => {
  const isAdmin = Number(user.admin) === 1;
  const isSparkles = Number(user.sparkles) === 1;
  const entityAccess = Array.isArray(user.entity_access)
    ? user.entity_access.filter((entity) => ["kl", "nnc"].includes(entity))
    : [];
  const token = jwt.sign(
    {
      userId: user.id,
      username: user.username,
      admin: isAdmin,
      sparkles: isSparkles,
      entityAccess,
    },
    config.JWT_SECRET,
    { expiresIn: "15m" },
  );
  const refreshToken = jwt.sign(
    {
      userId: user.id,
      username: user.username,
      admin: isAdmin,
      sparkles: isSparkles,
      entityAccess,
    },
    config.REFRESH_SECRET,
    { expiresIn: "7d" },
  );

  const isProd = process.env.NODE_ENV === "production";

  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(200).send({
    message: "Login successful.",
    token,
    admin: isAdmin,
    sparkles: isSparkles,
    entityAccess,
  });
};

const respondForAuthenticatedUser = (res, user) => {
  if (Number(user.active) === 2) {
    return res.status(403).send({
      message: "Admin needs to approve your account.",
    });
  }

  if (Number(user.active) !== 1) {
    return res.status(403).send({
      message: "Your account is not active.",
    });
  }

  return sendAuthTokens(res, user);
};

const notifyEmailEnabledAdmins = (data, pathwayData) => {
  console.log("[membership-email] Looking up email-enabled administrators", {
    registeredUserId: data.user.id,
    registeredUsername: data.user.username,
  });

  User.getEmailEnabledAdmins(async (adminError, adminEmails) => {
    if (adminError) {
      console.error("Unable to load email-enabled administrators:", adminError);
      return;
    }

    console.log("[membership-email] Matching administrators found", {
      count: adminEmails.length,
    });

    if (!adminEmails.length) {
      console.warn(
        "[membership-email] No admins matched admin=1 and enableEmail=1 with a profile email.",
      );
      return;
    }

    try {
      await sendMembershipRequestEmail({
        profile: {
          ...data.profile,
          username: data.user.username,
          adminEmails,
        },
        pathway: pathwayData,
      });
    } catch (emailError) {
      console.error("Unable to send membership request email:", emailError);
    }
  });
};

// Register a new user
exports.register = function (req, res) {
  if (
    !req.body ||
    !req.body.username ||
    !req.body.password ||
    !req.body.email
  ) {
    return res
      .status(400)
      .send({ message: "Username and password are required." });
  }

  const pathwayResult = parsePathwayPayload(req.body.pathway);
  if (pathwayResult.error) {
    return res.status(400).send({ message: pathwayResult.error });
  }
  const pathwayData = pathwayResult.pathwayData;

  // Hash the password before saving
  const hashedPassword = bcrypt.hashSync(req.body.password, 10);

  const user = new User({
    username: req.body.username,
    password: hashedPassword,
    active: 2,
  });

  const profileData = {
    firstname: req.body.firstName || req.body.firstname || "",
    lastname: req.body.lastName || req.body.lastname || "",
    email: req.body.email || "",
    current_city: req.body.current_city || "Hamilton",
    current_country: req.body.current_country || "New Zealand",
    year: req.body.yearOfGraduation || req.body.year || null,
    student_id: req.body.studentId || req.body.student_id || null,
  };

  // Empty strings from the signup form should become null for numeric/optional DB fields
  if (profileData.year === "" || profileData.year === undefined) {
    profileData.year = null;
  } else if (profileData.year !== null) {
    const parsedYear = Number(profileData.year);
    profileData.year = Number.isFinite(parsedYear) ? parsedYear : null;
  }
  if (profileData.student_id === "") {
    profileData.student_id = null;
  }

  User.create(user, profileData, pathwayData, function (err, data) {
    if (err) {
      const isDuplicateUsername =
        err.code === "ER_DUP_ENTRY" ||
        (err.code === "23505" &&
          (err.constraint === "users_username_key" ||
            String(err.message || "").includes("users_username_key")));

      if (isDuplicateUsername) {
        return res.status(409).send({
          message:
            "This username is already taken. Please choose a different one.",
        });
      }

      return res.status(500).send({
        message: err.message || "An error occurred during registration.",
      });
    }

    console.log("[membership-email] Registration committed", {
      userId: data.user.id,
      profileId: data.profile.id,
      active: data.user.active,
    });
    notifyEmailEnabledAdmins(data, pathwayData);
    res.status(201).send({ message: "User registered successfully." });
  });
};

// Register a new admin
exports.RegisterAdmin = function (req, res) {
  if (
    !req.body ||
    !req.body.username ||
    !req.body.password ||
    !req.body.email
  ) {
    return res
      .status(400)
      .send({ message: "Username and password are required." });
  }

  // Hash the password before saving
  const hashedPassword = bcrypt.hashSync(req.body.password, 10);

  const user = new User({
    username: req.body.username,
    password: hashedPassword,
    active: 1,
    admin: 1,
  });

  const profileData = {
    firstname: req.body.firstName || req.body.firstname || "",
    lastname: req.body.lastName || req.body.lastname || "",
    email: req.body.email || "",
    current_city: req.body.current_city || "Hamilton",
    current_country: req.body.current_country || "New Zealand",
  };

  User.create(user, profileData, function (err, data) {
    if (err) {
      const isDuplicateUsername =
        err.code === "ER_DUP_ENTRY" ||
        (err.code === "23505" &&
          (err.constraint === "users_username_key" ||
            String(err.message || "").includes("users_username_key")));

      if (isDuplicateUsername) {
        return res.status(409).send({
          message:
            "This username is already taken. Please choose a different one.",
        });
      }

      return res.status(500).send({
        message: err.message || "An error occurred during registration.",
      });
    }

    res.status(201).send({ message: "User registered successfully." });
  });
};

// Login and return a JWT
exports.login = function (req, res) {
  const login = req.body?.login || req.body?.username || req.body?.email;

  if (!login || !req.body?.password) {
    return res
      .status(400)
      .send({ message: "Username and password are required." });
  }

  User.findByLogin(login, function (err, data) {
    if (err) {
      if (err.kind === "not_found") {
        return res
          .status(401)
          .send({ message: "Username/email and password are required." });
      }
      return res
        .status(500)
        .send({ message: err.message || "An error occurred during login." });
    }

    // Compare the submitted password with the stored hash
    const passwordIsValid = bcrypt.compareSync(
      req.body.password,
      data.password,
    );
    if (!passwordIsValid) {
      return res
        .status(401)
        .send({ message: "Invalid username/email or password." });
    }

    return respondForAuthenticatedUser(res, data);
  });
};

const generateTemporaryPassword = () => {
  const characterSets = [
    "ABCDEFGHJKLMNPQRSTUVWXYZ",
    "abcdefghijkmnopqrstuvwxyz",
    "23456789",
    "!@#$%^&*_-+=",
  ];
  const allCharacters = characterSets.join("");
  const passwordCharacters = characterSets.map(
    (characters) => characters[crypto.randomInt(characters.length)],
  );

  while (passwordCharacters.length < 16) {
    passwordCharacters.push(allCharacters[crypto.randomInt(allCharacters.length)]);
  }

  for (let index = passwordCharacters.length - 1; index > 0; index -= 1) {
    const swapIndex = crypto.randomInt(index + 1);
    [passwordCharacters[index], passwordCharacters[swapIndex]] = [
      passwordCharacters[swapIndex],
      passwordCharacters[index],
    ];
  }

  return passwordCharacters.join("");
};

const genericForgotPasswordResponse = (res) =>
  res.status(200).send({
    message:
      "If an account exists for that email, a temporary password will be sent shortly.",
  });

const passwordResetCooldowns = new Map();
const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;

exports.forgotPassword = function (req, res) {
  const email = String(req.body?.email || "").trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).send({ message: "Enter a valid email address." });
  }

  const normalizedEmail = email.toLowerCase();
  const emailKey = crypto
    .createHash("sha256")
    .update(normalizedEmail)
    .digest("hex");
  const now = Date.now();
  const previousRequest = passwordResetCooldowns.get(emailKey);
  if (previousRequest && now - previousRequest < PASSWORD_RESET_COOLDOWN_MS) {
    return genericForgotPasswordResponse(res);
  }
  passwordResetCooldowns.set(emailKey, now);
  if (passwordResetCooldowns.size > 1000) {
    for (const [key, requestedAt] of passwordResetCooldowns) {
      if (now - requestedAt >= PASSWORD_RESET_COOLDOWN_MS) {
        passwordResetCooldowns.delete(key);
      }
    }
  }

  User.findByProfileEmail(normalizedEmail, (lookupError, user) => {
    if (lookupError) {
      if (lookupError.kind === "not_found") {
        return genericForgotPasswordResponse(res);
      }
      console.error("[password-reset] Account lookup failed.");
      return res.status(500).send({ message: "Unable to process the request." });
    }

    const temporaryPassword = generateTemporaryPassword();
    const temporaryPasswordHash = bcrypt.hashSync(temporaryPassword, 10);

    User.updatePasswordById(user.id, temporaryPasswordHash, async (updateError) => {
      if (updateError) {
        console.error("[password-reset] Temporary password update failed.");
        return res.status(500).send({ message: "Unable to process the request." });
      }

      try {
        await sendTemporaryPasswordEmail({
          email: normalizedEmail,
          temporaryPassword,
        });
      } catch (emailError) {
        await new Promise((resolve) => {
          User.restorePasswordById(
            user.id,
            temporaryPasswordHash,
            user.password,
            (restoreError) => {
              if (restoreError) {
                console.error(
                  "[password-reset] Could not restore the previous password.",
                );
              }
              resolve();
            },
          );
        });
        console.error(
          "[password-reset] Unable to send the temporary password email:",
          emailError.message,
        );
      }

      return genericForgotPasswordResponse(res);
    });
  });
};

exports.resetPassword = function (req, res) {
  const currentPassword = req.body?.currentPassword;
  const newPassword = req.body?.newPassword;
  const strongPassword =
    typeof newPassword === "string" &&
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(newPassword);

  if (!currentPassword || !strongPassword) {
    return res.status(400).send({
      message:
        "New password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.",
    });
  }

  User.findByUsername(req.username, (lookupError, user) => {
    if (lookupError) {
      if (lookupError.kind === "not_found") {
        return res.status(400).send({ message: "Current password is incorrect." });
      }
      return res.status(500).send({ message: "Unable to verify current password." });
    }

    if (!bcrypt.compareSync(currentPassword, user.password)) {
      return res.status(400).send({ message: "Current password is incorrect." });
    }

    const passwordHash = bcrypt.hashSync(newPassword, 10);
    User.updatePasswordById(user.id, passwordHash, (updateError) => {
      if (updateError) {
        return res.status(500).send({ message: "Unable to update password." });
      }
      return res.status(200).send({ message: "Password updated successfully." });
    });
  });
};

// Refresh and return a new JWT
exports.refresh = function (req, res) {
  // 5. Extract the refresh token directly from cookies, not body/headers
  const refreshToken = req.cookies.refreshToken;

  if (!refreshToken) {
    return res.status(401).json({ message: "Refresh token missing" });
  }

  try {
    const decoded = jwt.verify(refreshToken, config.REFRESH_SECRET);
    User.getAccessById(decoded.userId, (lookupError, user) => {
      if (lookupError?.kind === "not_found" || Number(user?.active) !== 1) {
        return res.status(403).json({ message: "Account is no longer active." });
      }
      if (lookupError) {
        console.error("Unable to load refreshed account access:", lookupError);
        return res.status(500).json({ message: "Unable to refresh account access." });
      }

      const isAdmin = Number(user.admin) === 1;
      const entityAccess = Array.isArray(user.entity_access)
        ? user.entity_access.filter((entity) => ["kl", "nnc"].includes(entity))
        : [];
      const token = jwt.sign(
        {
          userId: user.id,
          username: user.username,
          admin: isAdmin,
          sparkles: Number(user.sparkles) === 1,
          entityAccess,
        },
        config.JWT_SECRET,
        { expiresIn: "15m" },
      );

      return res.json({
        token,
        admin: isAdmin,
        sparkles: Number(user.sparkles) === 1,
        entityAccess,
      });
    });
  } catch (err) {
    return res
      .status(403)
      .json({ message: "Invalid or expired refresh token" });
  }
};

exports.getEntityAccessUsers = function (req, res) {
  User.getEntityAccessUsers((error, users) => {
    if (error) {
      return res.status(500).send({
        message: error.message || "Unable to load entity users.",
      });
    }
    return res.status(200).send({ data: users });
  });
};

exports.createManagedUser = function (req, res) {
  const username = String(req.body?.username || "").trim();
  const password = req.body?.password;
  const email = String(req.body?.email || "").trim();
  const entityAccess = req.body?.entity_access;
  const sparkles = req.body?.sparkles;

  if (!username || !password || !email) {
    return res.status(400).send({ message: "Username, password, and email are required." });
  }
  if (
    !Array.isArray(entityAccess) ||
    entityAccess.some((entity) => !["kl", "nnc"].includes(entity)) ||
    typeof sparkles !== "boolean" ||
    (!entityAccess.length && !sparkles)
  ) {
    return res.status(400).send({
      message: "Select at least one valid business permission.",
    });
  }
  if (username.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).send({ message: "Enter a valid username and email address." });
  }
  if (String(password).length < 8) {
    return res.status(400).send({ message: "Password must be at least 8 characters." });
  }

  const user = new User({
    username,
    password: bcrypt.hashSync(password, 10),
    active: 1,
    entityAccess,
    sparkles: Number(sparkles),
  });
  const profile = {
    firstname: String(req.body?.firstName || "").trim(),
    lastname: String(req.body?.lastName || "").trim(),
    email,
  };
  User.create(user, profile, (error, data) => {
    if (error) {
      if (error.code === "23505" || error.code === "ER_DUP_ENTRY") {
        return res.status(409).send({ message: "That username is already taken." });
      }
      return res.status(500).send({
        message: error.message || "Unable to create the user.",
      });
    }
    return res.status(201).send({
      message: "User created.",
      user: {
        id: data.user.id,
        username: data.user.username,
        active: data.user.active,
        entity_access: entityAccess,
        sparkles,
      },
    });
  });
};

exports.setManagedUserAccess = function (req, res) {
  const userId = Number(req.params.id);
  const entityAccess = req.body?.entity_access;
  const sparkles = req.body?.sparkles;
  if (
    !Number.isInteger(userId) ||
    userId <= 0 ||
    !Array.isArray(entityAccess) ||
    entityAccess.some((entity) => !["kl", "nnc"].includes(entity)) ||
    typeof sparkles !== "boolean"
  ) {
    return res.status(400).send({ message: "Choose valid business permissions." });
  }
  User.setBusinessAccess(userId, entityAccess, sparkles, (error, user) => {
    if (error) {
      if (error.kind === "not_found") {
        return res.status(404).send({ message: "Active non-admin user not found." });
      }
      return res.status(500).send({
        message: error.message || "Unable to update user access.",
      });
    }
    return res.status(200).send({ message: "User access updated.", user });
  });
};

// Clear cookie and log out user
exports.logout = function (req, res) {
  const isProd = process.env.NODE_ENV === "production";

  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/",
  });

  // Remove cookies issued before the cookie path was made explicit.
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/auth",
  });

  return res.status(200).send({ message: "Logged out successfully." });
};

exports.updateEnableEmail = function (req, res) {
  const userId = req.userId;
  const enabledValue = req.body?.enableEmail;

  if (!userId) {
    return res.status(401).send({ message: "Authentication required." });
  }

  const enabled =
    enabledValue === true || enabledValue === 1 || enabledValue === "1";

  User.updateEnableEmail(userId, enabled, function (err, data) {
    if (err) {
      if (err.kind === "not_found") {
        return res.status(404).send({ message: "User not found." });
      }

      return res.status(500).send({
        message: err.message || "Unable to update email notification setting.",
      });
    }

    return res.status(200).send({
      message: "Email notification preference updated.",
      user: data,
    });
  });
};

exports.getMembershipRequests = function (req, res) {
  User.getByActive(2, function (err, users) {
    if (err) {
      return res.status(500).send({
        message: err.message || "Unable to load membership requests.",
      });
    }

    res.status(200).send({
      data: users || [],
    });
  });
};

exports.getAdmins = function (req, res) {
  User.getAdmins(function (err, users) {
    if (err) {
      return res.status(500).send({
        message: err.message || "Unable to load admin users.",
      });
    }

    return res.status(200).send({
      data: users || [],
    });
  });
};

exports.approveMembershipRequest = function (req, res) {
  const userId = Number(req.params.id);

  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).send({ message: "A valid user ID is required." });
  }

  User.approveById(userId, function (err, data) {
    if (err) {
      if (err.kind === "not_found") {
        return res
          .status(404)
          .send({ message: "Pending membership request not found." });
      }

      return res.status(500).send({
        message: err.message || "Unable to approve membership request.",
      });
    }

    return res.status(200).send({
      message: "Membership request approved.",
      user: data,
    });
  });
};
exports.declineMembershipRequest = function (req, res) {
  const userId = Number(req.params.id);

  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).send({ message: "A valid user ID is required." });
  }

  User.declineById(userId, function (err, data) {
    if (err) {
      if (err.kind === "not_found") {
        return res
          .status(404)
          .send({ message: "Pending membership request not found." });
      }

      return res.status(500).send({
        message: err.message || "Unable to decline membership request.",
      });
    }

    return res.status(200).send({
      message: "Membership request declined.",
      user: data,
    });
  });
};

exports.disableUser = function (req, res) {
  const userId = Number(req.params.id);

  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).send({ message: "A valid user ID is required." });
  }

  User.disableById(userId, function (err, data) {
    if (err) {
      if (err.kind === "not_found") {
        return res.status(404).send({ message: "User not found." });
      }

      return res.status(500).send({
        message: err.message || "Unable to disable user.",
      });
    }

    return res.status(200).send({
      message: "User disabled.",
      user: data,
    });
  });
};

exports.approveMembershipRequests = function (req, res) {
  const userIds = Array.isArray(req.body?.userIds) ? req.body.userIds : [];
  const normalizedIds = userIds
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0);

  if (!normalizedIds.length) {
    return res
      .status(400)
      .send({ message: "Select at least one membership request to approve." });
  }

  User.approveByIds(normalizedIds, function (err, approvedUsers) {
    if (err) {
      return res.status(500).send({
        message:
          err.message || "Unable to approve selected membership requests.",
      });
    }

    return res.status(200).send({
      message: "Selected membership requests approved.",
      users: approvedUsers || [],
    });
  });
};
exports.getPendingMembershipRequests = function (req, res) {
  User.getPendingMembershipRequests(function (err, users) {
    if (err) {
      return res.status(500).send({
        message: err.message || "Unable to load pending membership requests.",
      });
    }

    return res.status(200).send({
      count: Number(users?.count || 0),
    });
  });
};
