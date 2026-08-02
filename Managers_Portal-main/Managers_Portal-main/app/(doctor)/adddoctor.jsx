import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TextInput, StyleSheet, Platform, TouchableOpacity,
  useColorScheme, useWindowDimensions, Alert, ScrollView,
  ActivityIndicator, KeyboardAvoidingView,
} from 'react-native';
import NetInfo from "@react-native-community/netinfo";
import AsyncStorage from '@react-native-async-storage/async-storage'; 
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { themes } from "../../constants/themes";
import { db } from '../../doctorauthentication/firebase'; 
import { collection, addDoc, serverTimestamp, query, where, getDocs } from "firebase/firestore";
import { useRouter } from 'expo-router';

// UI Components
import Loading from "../components/loading"; 
import NoInternet from "../components/nointernet";
import ServerError from "../components/servererror";

const AddDoctor = () => { 
  const router = useRouter();
  const { width } = useWindowDimensions();
  const colorScheme = useColorScheme();
  const theme = themes[colorScheme] ?? themes.light;

  const [isOnline, setIsOnline] = useState(null);
  const [isSaving, setIsSaving] = useState(false); 
  const [serverError, setServerError] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  
  // --- Session & Readiness state (Matching AddPatient) ---
  const [session, setSession] = useState({ uid: null, hospitalId: null });
  const [isReady, setIsReady] = useState(false);

  const [formData, setFormData] = useState({
    name: '', 
    email: '', 
    phone: '', 
    doctorId: '',
    specialization: '' 
  });

  // --- Internet Verification (Ping Test) ---
  const checkweb = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      await fetch("https://8.8.8.8", { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
      return true;
    } catch { return false; } finally { clearTimeout(timeoutId); }
  };

  const checkConnection = useCallback(async () => {
    const state = await NetInfo.fetch();
    let status = state.isConnected === true;
    if (status) status = await checkweb();
    setIsOnline(status);
    return status;
  }, []);

  // --- Load Session from AsyncStorage ---
  useEffect(() => {
    const loadSession = async () => {
      try {
        const storedData = await AsyncStorage.getItem('userSession');
        if (storedData) {
          const parsed = JSON.parse(storedData);
          setSession({ uid: parsed.uid, hospitalId: parsed.hospitalId });
        }
      } catch (e) {
        console.error("Failed to load session", e);
      } finally {
        setIsReady(true);
      }
    };

    loadSession();
    checkConnection();

    const unsubscribe = NetInfo.addEventListener(async (state) => {
      let online = state.isConnected === true;
      if (online) online = await checkweb();
      setIsOnline(online);
    });
    return () => unsubscribe();
  }, [checkConnection]);

  // --- Email Delivery Logic ---
  const sendEmail = async (params) => {
    try {
      await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Origin': 'http://localhost' 
        },
        body: JSON.stringify({
          service_id: "service_fhr2feo",
          template_id: "template_myic239",
          user_id: "Kel59WCrlPVtvhOhr",
          template_params: params,
        }),
      });
    } catch (error) {
      console.log("Email Delivery Error:", error);
    }
  };

  const showNotify = (title, msg) => {
    Platform.OS === 'web' ? window.alert(`${title}: ${msg}`) : Alert.alert(title, msg);
  };

  const validate = () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.name.trim() || !formData.email.trim() || !formData.phone.trim() || !formData.doctorId.trim() || !formData.specialization.trim()) {
      showNotify("Missing Fields", "Please complete all fields.");
      return false;
    }
    if (!emailRegex.test(formData.email.trim())) {
      showNotify("Invalid Email", "Please enter a valid email address.");
      return false;
    }
    return true;
  };

  const registerDoctor = async () => {
    if (!validate()) return;
    
    setIsSaving(true);
    setServerError(false);

    const online = await checkConnection();
    if (!online) {
      setIsSaving(false);
      return; 
    }

    try {
      const formattedDocId = formData.doctorId.toUpperCase().trim();
      
      // Step 1: Global Uniqueness Check
      const doctorsRef = collection(db, "doctor_details");
      const q = query(doctorsRef, where("doctorid", "==", formattedDocId));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        showNotify("ID Taken", `Doctor ID "${formattedDocId}" is already registered.`);
        setIsSaving(false);
        return; 
      }

      // Step 2: Firestore Entry using Session Data
      await addDoc(collection(db, "doctor_details"), {
        doctorname: formData.name.trim(),
        doctormail: formData.email.toLowerCase().trim(),
        mobile: formData.phone.trim(),
        hospitalid: session.hospitalId?.toUpperCase().trim() || "N/A", // Use Session Hospital ID
        doctorid: formattedDocId,
        speciality: formData.specialization.trim(), 
        addedby: session.uid, // Use Session UID
        status: "verified",
        createdAt: serverTimestamp()
      });

      // Step 3: Notification Email
      await sendEmail({
        doctorname: formData.name,
        doctormail: formData.email.trim(),
        hospitalid: session.hospitalId,
        doctorid: formattedDocId,
        mobile: formData.phone,
        specialization: formData.specialization.trim(),
      });

      showNotify("Success", "Doctor registered successfully.");
      setFormData({ name: '', email: '', phone: '', doctorId: '', specialization: '' });
      
    } catch (e) {
      console.error("Registration Error:", e);
      setServerError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const renderInput = (label, icon, field, placeholder, keyboard = 'default') => (
    <View style={styles.inputContainer}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <View style={[styles.inputBox, { backgroundColor: theme.card, borderColor: focusedField === field ? theme.primary : theme.border, borderWidth: 1.5 }]}>
        <MaterialCommunityIcons name={icon} size={20} color={focusedField === field ? theme.primary : "#94a3b8"} />
        <TextInput
          placeholder={placeholder}
          placeholderTextColor="#94a3b8"
          value={formData[field]}
          onChangeText={(val) => setFormData({...formData, [field]: val})}
          onFocus={() => setFocusedField(field)}
          importantForAutofill="no"  
           textContentType="none"
           autoComplete="off"
            importantForAccessibility="no-hide-descendants"
          onBlur={() => setFocusedField(null)}
          keyboardType={keyboard}
          style={[styles.input, { color: theme.text }]}
          {...(Platform.OS === 'web' && { outlineStyle: 'none' })}
        />
      </View>
    </View>
  );

  if (isOnline === null || !isReady) return <Loading />;
  if (isOnline === false) return <NoInternet checkConnection={checkConnection} />;
  if (serverError) return <ServerError onRetry={registerDoctor} />;

  return (
    <SafeAreaView style={[styles.mainContainer, { backgroundColor: theme.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={[styles.card, { backgroundColor: theme.card, width: width > 768 ? 480 : width * 0.9 }]}>
            
            <View style={[styles.iconWrapper, { backgroundColor: theme.primary + '15' }]}>
              <MaterialCommunityIcons name="doctor" size={36} color={theme.primary} />
            </View>
            
            <Text style={[styles.title, { color: theme.text }]}>Doctor Registration</Text>
            <Text style={[styles.subtitle, { color: theme.subText }]}>Add New Doctor</Text>

            <View style={styles.badgeRow}>
              <View style={[styles.badge, { backgroundColor: theme.primary + '20' }]}>
                <Text style={[styles.badgeText, { color: theme.primary }]}>FACILITY: {session.hospitalId || "N/A"}</Text>
              </View>
            </View>

            <View style={styles.form}>
              {renderInput("Doctor Name", "account-outline", "name", "Full Name")}
              {renderInput("Email Address", "email-outline", "email", "email@hospital.com", "email-address")}
              {renderInput("Specialization", "stethoscope", "specialization", "e.g. Cardiology")}
              {renderInput("Mobile Number", "phone-outline", "phone", "Primary Contact", "phone-pad")}
              {renderInput("Medical License / ID", "identifier", "doctorId", "Unique Doctor ID")}
              
              <TouchableOpacity 
                style={[styles.saveBtn, { backgroundColor: theme.primary, opacity: isSaving ? 0.7 : 1 }]} 
                onPress={registerDoctor} 
                disabled={isSaving}
              >
                {isSaving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Complete Registration</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  mainContainer: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 40 },
  card: { padding: 25, borderRadius: 30, elevation: 4, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10 },
  iconWrapper: { width: 70, height: 70, borderRadius: 22, justifyContent: 'center', alignItems: 'center', alignSelf: 'center', marginBottom: 15 },
  title: { fontSize: 26, fontWeight: '900', textAlign: 'center' },
  subtitle: { fontSize: 14, textAlign: 'center', marginBottom: 10, fontWeight: '600' },
  badgeRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 25 },
  badge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  badgeText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  form: { width: '100%' },
  inputContainer: { marginBottom: 18 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 8, marginLeft: 4 },
  inputBox: { height: 58, borderRadius: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15 },
  input: { flex: 1, marginLeft: 10, fontSize: 16, ...(Platform.OS === 'web' ? { outlineStyle: "none" } : {})  },
  saveBtn: { height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginTop: 15 },
  saveText: { color: '#fff', fontSize: 17, fontWeight: '700' }
});

export default AddDoctor;