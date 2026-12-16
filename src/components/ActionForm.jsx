import { useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  Group,
  NumberInput,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { IconPlayerPlay } from '@tabler/icons-react'

function today() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`
}

function initialValues(action) {
  const values = {}
  for (const param of action.params ?? []) {
    if (param.type === 'bool') values[param.name] = Boolean(param.default)
    else if (param.type === 'date') values[param.name] = param.default ?? today()
    else if (param.type === 'number') values[param.name] = param.default ?? null
    else values[param.name] = param.default ?? ''
  }
  return values
}

export function ActionForm({ action, onRun, running, fieldErrors, error }) {
  const [values, setValues] = useState(() => initialValues(action))

  function set(name, value) {
    setValues((previous) => ({ ...previous, [name]: value }))
  }

  function submit(event) {
    event.preventDefault()
    onRun(values)
  }

  return (
    <form onSubmit={submit}>
      <Stack gap="sm">
        {action.description ? (
          <Text size="xs" c="dimmed">
            {action.description}
          </Text>
        ) : null}

        {error ? (
          <Alert color="red" variant="light" p={8}>
            <Text size="xs">{error}</Text>
          </Alert>
        ) : null}

        <Group grow align="flex-start" gap="sm">
          {(action.params ?? []).map((param) => {
            const shared = {
              label: param.label ?? param.name,
              description: param.description,
              error: fieldErrors?.[param.name],
            }

            if (param.type === 'select') {
              return (
                <Select
                  key={param.name}
                  {...shared}
                  data={(param.options ?? []).map((option) =>
                    typeof option === 'string' ? option : option,
                  )}
                  value={values[param.name] ?? null}
                  onChange={(value) => set(param.name, value ?? '')}
                  allowDeselect={false}
                  checkIconPosition="right"
                />
              )
            }

            if (param.type === 'bool') {
              return (
                <Checkbox
                  key={param.name}
                  label={param.label ?? param.name}
                  description={param.description}
                  checked={Boolean(values[param.name])}
                  onChange={(event) => set(param.name, event.currentTarget.checked)}
                  mt={22}
                />
              )
            }

            if (param.type === 'number') {
              return (
                <NumberInput
                  key={param.name}
                  {...shared}
                  value={values[param.name] ?? ''}
                  onChange={(value) => set(param.name, value)}
                  min={param.min}
                  max={param.max}
                />
              )
            }

            return (
              <TextInput
                key={param.name}
                {...shared}
                type={param.type === 'date' ? 'date' : 'text'}
                value={values[param.name] ?? ''}
                onChange={(event) => set(param.name, event.currentTarget.value)}
                placeholder={param.patternHint}
              />
            )
          })}
        </Group>

        <Group justify="space-between" align="center">
          <Text size="10px" c="dimmed" className="mono">
            args become argv — no shell
          </Text>
          <Button type="submit" variant="light" color="orange" leftSection={<IconPlayerPlay size={13} />} loading={running}>
            Run
          </Button>
        </Group>
      </Stack>
    </form>
  )
}
