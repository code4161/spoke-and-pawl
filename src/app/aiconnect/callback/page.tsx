'use client';
import { finishSignIn } from '@tensorpass/aiconnect/callback';
import { useEffect } from 'react';
import { useLanguage } from '@/components/Language.tsx';

export default function Callback() {
  const { words } = useLanguage();
  useEffect(() => { finishSignIn(); }, []);
  return <p>{words.callback}</p>;
}
