export const isOrganizationSlug = (value: string) =>
  value.length >= 2 && value.length <= 60 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

export const isStrongPassword = (value: string) =>
  value.length >= 12 && value.length <= 128;
