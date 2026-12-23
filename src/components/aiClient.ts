import { AiConnect } from '@tensorpass/aiconnect';

// Free answers go to free models whose providers may train on them. A signed in customer's chat can hold their orders
// and repairs, so it is answered by their own AI account alone.
export const aiOptions = (signedIn: boolean) => ({
  siteKey: process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY, signInCallback: '/aiconnect/callback', freeAnswers: !signedIn });
export const aiClient = (signedIn: boolean) => new AiConnect(aiOptions(signedIn));
