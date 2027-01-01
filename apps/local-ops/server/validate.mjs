// Validates form values against the declared parameter schema. The point is
// that a value reaching `spawn` can only be one the action declared: a select
// can only emit one of its options, a date must look like a date, and free text
// carries a pattern when it is not a fixed vocabulary.
export function validateParams(params = [], input = {}) {
  const values = {}
  const errors = {}

  for (const param of params) {
    const raw = input?.[param.name]
    const type = param.type ?? 'text'

    if (type === 'bool') {
      values[param.name] = raw === undefined ? Boolean(param.default) : Boolean(raw)
      continue
    }

    if (raw === undefined || raw === null || raw === '') {
      if (param.required) {
        errors[param.name] = 'Required'
        continue
      }
      values[param.name] = param.default ?? (type === 'number' ? null : '')
      continue
    }

    if (type === 'select') {
      const allowed = (param.options ?? []).map((option) =>
        typeof option === 'string' ? option : option.value,
      )
      const value = String(raw)
      if (!allowed.includes(value)) {
        errors[param.name] = 'Not an allowed value'
        continue
      }
      values[param.name] = value
      continue
    }

    if (type === 'date') {
      const value = String(raw)
      const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
      if (!valid) {
        errors[param.name] = 'Use YYYY-MM-DD'
        continue
      }
      values[param.name] = value
      continue
    }

    if (type === 'number') {
      const value = Number(raw)
      if (!Number.isFinite(value)) {
        errors[param.name] = 'Not a number'
        continue
      }
      if (param.min !== undefined && value < param.min) {
        errors[param.name] = `Minimum ${param.min}`
        continue
      }
      if (param.max !== undefined && value > param.max) {
        errors[param.name] = `Maximum ${param.max}`
        continue
      }
      values[param.name] = value
      continue
    }

    const value = String(raw)
    if (param.maxLength && value.length > param.maxLength) {
      errors[param.name] = `At most ${param.maxLength} characters`
      continue
    }
    if (param.pattern && !new RegExp(param.pattern).test(value)) {
      errors[param.name] = param.patternHint ?? 'Invalid format'
      continue
    }
    values[param.name] = value
  }

  return { values, errors, ok: Object.keys(errors).length === 0 }
}

// argv elements never pass through a shell, but they still must be strings.
export function assertArgv(argv) {
  if (!Array.isArray(argv) || argv.length === 0) throw new Error('Action produced no command')
  for (const arg of argv) {
    if (typeof arg !== 'string' || arg.includes('\u0000')) {
      throw new Error('Action produced an invalid argument')
    }
  }
  return argv
}
