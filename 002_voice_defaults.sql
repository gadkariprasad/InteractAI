-- Optional: run this on a database created from 001 BEFORE the voice update.
-- New signups get spoken AI replies ON and a volume setting; existing users keep their own choices
-- and simply gain a default volume of 100%.
alter table public.profiles
  alter column voice_preferences
  set default '{"ttsEnabled": true, "speechRate": 1.0, "speechPitch": 1.0, "speechVolume": 1.0, "voiceName": "", "sttLang": "en-US"}'::jsonb;

update public.profiles
  set voice_preferences = jsonb_set(voice_preferences, '{speechVolume}', '1.0'::jsonb, true)
  where not (voice_preferences ? 'speechVolume');
