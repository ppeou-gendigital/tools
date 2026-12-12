import { createTheme } from '@mantine/core'

// Mirrors the AEM Jump extension theme: dense tool type, tight radii, orange
// accent. The studio adds NumberInput and Button defaults because its editor is
// form-heavy in a way the popup is not.
export const theme = createTheme({
  primaryColor: 'orange',
  defaultRadius: 'md',
  cursorType: 'pointer',
  fontSizes: {
    xs: '11px',
    sm: '12px',
    md: '13px',
    lg: '15px',
    xl: '17px',
  },
  components: {
    Badge: { defaultProps: { size: 'xs', radius: 'sm' } },
    ActionIcon: { defaultProps: { size: 'sm', variant: 'subtle' } },
    Tooltip: { defaultProps: { openDelay: 300, withArrow: true } },
    TextInput: { defaultProps: { size: 'xs' } },
    NumberInput: { defaultProps: { size: 'xs' } },
    Switch: { defaultProps: { size: 'xs' } },
    Button: { defaultProps: { size: 'xs' } },
  },
})
