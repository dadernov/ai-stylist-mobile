/**
 * The sign-in form's rules, checked before anything is sent (the server's own, ai-server/accounts.py): a login of 3–32
 * latin letters, digits, dot, dash or underscore; a password of at least 8 characters. Each problem is one plain line
 * (a Russian source string for t()) and the field it belongs to.
 */
export const LOGIN_RULE = /^[a-zA-Z0-9._-]+$/;
export const LOGIN_MIN = 3;
export const LOGIN_MAX = 32;
export const PASSWORD_MIN = 8;

export type CredentialField = 'login' | 'password';
export type CredentialProblem = { field: CredentialField; message: string } | null;

export function loginProblem(raw: string): CredentialProblem {
  const login = raw.trim();
  if (!login) return { field: 'login', message: 'Введи логин' };
  if (!LOGIN_RULE.test(login)) return { field: 'login', message: 'В логине только латиница, цифры, точка, дефис или подчёркивание' };
  if (login.length < LOGIN_MIN || login.length > LOGIN_MAX) return { field: 'login', message: 'Логин — от 3 до 32 символов' };
  return null;
}

export function checkCredentials(mode: 'signIn' | 'register', login: string, password: string): CredentialProblem {
  const name = loginProblem(login);
  if (name) return name;
  if (!password) return { field: 'password', message: 'Введи пароль' };
  // Every account's password has at least 8 characters: a shorter one at sign-in is cut short, not wrong.
  if (password.length < PASSWORD_MIN) return { field: 'password', message: mode === 'register' ? 'Пароль — не короче 8 символов' : 'Пароль — не короче 8 символов. Проверь, что он введён целиком' };
  return null;
}

/** The prefilled support message of «Забыл пароль?» (its first line is what the server keeps whatever else is sent). */
export const resetMessage = (login: string) => `Сброс пароля для логина ${login.trim().toLowerCase()}`;
