import { Stack } from 'expo-router';

export default function PatientLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="vieworremovepatient" />
            <Stack.Screen name="addpatient" />
      <Stack.Screen name="addpresciption" />
    </Stack>
  );
}