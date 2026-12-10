// Every browser test starts like a returning student: the first-visit welcome already answered and
// the lesson tour done, so the ? marks and the welcome do not cover what the tests click.
// tests/e2e/guide.spec.ts turns this off to test the guide itself.
export function guideOff(port: number) {
  return {
    cookies: [],
    origins: [{
      origin: `http://localhost:${port}`,
      localStorage: [
        { name: 'dsa-onboarding-done', value: '1' },
        { name: 'dsa-guide', value: '{"tourDone":true}' },
      ],
    }],
  };
}
