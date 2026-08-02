import { Stack } from 'expo-router';

export default function DoctorLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="adddoctor" />
      <Stack.Screen name="myhospitaldoctors" />
      <Stack.Screen name="vieworremovedoctor" />
    </Stack>
  );
}