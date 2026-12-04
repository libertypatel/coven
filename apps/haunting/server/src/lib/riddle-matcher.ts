/** Pure function. Trims and lower-cases both sides before comparing. */
export function matchAnswer(answer: string, acceptedAnswers: string[]): boolean {
  const normalized = answer.trim().toLowerCase();
  return acceptedAnswers.some((a) => a.trim().toLowerCase() === normalized);
}
