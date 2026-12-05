import type { RequestHandler } from "express";
const registerValidation: RequestHandler = (req, res, next) => {
  const {
    firstname,
    middlename,
    lastname,
    gender,
    dob,
    email,
    mobileno,
    password,
    cnfPassword,
  } = req.body ?? {};
  const nameRegex = /^[a-zA-Z]+$/;

  const sendError = (error: string) => {
    console.error(error);
    return res.status(422).json({ success: false, message: error });
  };

  if (password !== cnfPassword) {
    return sendError("Passwords do not match");
  }

  if (typeof firstname !== "string" || firstname.length > 80 || firstname.length < 2 || !nameRegex.test(firstname)) {
    return sendError("Invalid First Name (Min 2 chars, alphabets only)");
  }
  if (middlename && (typeof middlename !== "string" || middlename.length > 80 || middlename.length < 2 || !nameRegex.test(middlename))) {
    return sendError("Invalid Middle Name (Min 2 chars, alphabets only)");
  }
  if (typeof lastname !== "string" || lastname.length > 80 || lastname.length < 2 || !nameRegex.test(lastname)) {
    return sendError("Invalid Last Name (Min 2 chars, alphabets only)");
  }

  const validateInput = (type: string, value: string) => {
    const patterns = {
      password:
        /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+={}\[\]:;"'<>,.?/\\|~`-])[^\s]{8,}$/,
      name: /^[a-zA-Z]+$/,
      email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
      dob: /^\d{2}-\d{2}-\d{4}$/,
      mobile: /^\d{10}$/,
    };

    if (typeof value !== "string") return sendError("Invalid " + type + ".");
    switch (type) {
      case "password":
        if (!value) return sendError("Password is required.");
        if (/\s/.test(value))
          return sendError("Password cannot contain spaces.");
        if (!/(?=.*[A-Z])/.test(value))
          return sendError("Password needs at least one capital letter.");
        if (!/(?=.*\d)/.test(value))
          return sendError("Password needs at least one number.");
        if (!/(?=.*[!@#$%^&*()_+])/.test(value))
          return sendError("Password needs at least one symbol.");
        if (Buffer.byteLength(value) > 72) return sendError("Password must be at most 72 bytes.");
        if (value.length < 8)
          return sendError("Password must be at least 8 characters long.");
        break;

      case "email":
        if (!value) return sendError("Email is required.");
        if (value.length > 254 || !patterns.email.test(value.trim()))
          return sendError("Please enter a valid email address.");
        break;

      case "gender":
        const accept = ["male", "female", "other"];
        if (!value || !accept.includes(value.toLowerCase()))
          return sendError("Invalid gender");
        break;

      case "dob":
        if (!value || !patterns.dob.test(value))
          return sendError("Invalid format. Use DD-MM-YYYY.");
        const [day, month, year] = value.split("-").map(Number);
        if (month < 1 || month > 12) return sendError("Invalid month (01-12).");
        if (day < 1 || day > 31) return sendError("Invalid day (01-31).");
        const birthday = new Date(year, month - 1, day);
        if (year < 1800 || birthday.getFullYear() !== year || birthday.getMonth() !== month - 1 || birthday.getDate() !== day) {
          return sendError("Enter a valid date of birth.");
        }
        const cutoff = new Date();
        cutoff.setFullYear(cutoff.getFullYear() - 13);
        if (birthday > cutoff) return sendError("You must be at least 13 years old.");
        break;

      case "mobile":
        const str = String(value || "");
        if (str.length !== 10 || !/^[0-9]+$/.test(str))
          return sendError("Mobile number must be exactly 10 digits.");
        break;
    }
    return null;
  };

  if (validateInput("email", email)) return;
  if (validateInput("password", password)) return;
  if (validateInput("gender", gender)) return;
  if (validateInput("dob", dob)) return;
  if (validateInput("mobile", mobileno)) return;

  next();
};

export default registerValidation;
