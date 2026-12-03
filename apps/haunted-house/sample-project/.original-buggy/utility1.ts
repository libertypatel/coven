/**
 * utility1.ts - Checks if a string is a valid email address
 */

export function isValidEmail(email: string): boolean {
  // Basic email validation pattern
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  
  if (typeof email !== 'string') {
    return false;
  }
  
  if (email.length === 0) {
    return false;
  }
  
  if (email.length > 254) {
    return false;
  }
  
  return emailPattern.test(email);
}
