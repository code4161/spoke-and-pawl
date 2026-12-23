'use client';
import { finishSignIn } from '@tensorpass/aiconnect/callback';
import { useEffect } from 'react';

export default function Callback() {
  useEffect(() => { finishSignIn(); }, []);
  return <p>Signing in. You can close this window if it stays open.</p>;
}
