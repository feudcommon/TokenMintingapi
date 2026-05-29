function validate(body, rules) {
  const errors = [];
  for (const [field, checks] of Object.entries(rules)) {
    const value = body[field];
    if (checks.required && (value === undefined || value === null || value === '')) {
      errors.push({ field, message: `${field} is required` }); continue;
    }
    if (value === undefined || value === null) continue;
    if (checks.type && typeof value !== checks.type)         errors.push({ field, message: `${field} must be a ${checks.type}` });
    if (checks.min !== undefined && value < checks.min)      errors.push({ field, message: `${field} must be >= ${checks.min}` });
    if (checks.max !== undefined && value > checks.max)      errors.push({ field, message: `${field} must be <= ${checks.max}` });
    if (checks.minLength && value.length < checks.minLength) errors.push({ field, message: `${field} must be at least ${checks.minLength} characters` });
    if (checks.maxLength && value.length > checks.maxLength) errors.push({ field, message: `${field} must be at most ${checks.maxLength} characters` });
    if (checks.pattern && !checks.pattern.test(value))       errors.push({ field, message: checks.patternMsg || `${field} format is invalid` });
  }
  return errors;
}
module.exports = { validate };
