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
import { db, auth } from '../../doctorauthentication/firebase'; 
import { collection, addDoc, serverTimestamp, query, where, getDocs } from "firebase/firestore";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { useRouter } from 'expo-router';

import Loading from "../components/loading"; 
import NoInternet from "../components/nointernet";
import ServerError from "../components/servererror";

const AddPatient = () => { 
  const router = useRouter();
  const { width } = useWindowDimensions();
  const colorScheme = useColorScheme();
  const theme = themes[colorScheme] ?? themes.light;

  const [isOnline, setIsOnline] = useState(null);
  const [isSaving, setIsSaving] = useState(false); 
  const [serverError, setServerError] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  
  const [isReady, setIsReady] = useState(false);

  const [formData, setFormData] = useState({
    name: '', 
    email: '', 
    phone: '', 
    patientId: ''
  });

  const checkweb = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      await fetch("https://8.8.8.8", { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const checkConnection = useCallback(async () => {
    const state = await NetInfo.fetch();
    let status = state.isConnected === true;
    if (status) status = await checkweb(); 
    setIsOnline(status);
    return status;
  }, []);

  useEffect(() => {
    checkConnection();
    setIsReady(true);

    const unsubscribe = NetInfo.addEventListener(async (state) => {
      let online = state.isConnected === true;
      if (online) online = await checkweb();
      setIsOnline(online);
    });
    return () => unsubscribe();
  }, [checkConnection]);

  const generateRandomPassword = (length = 10) => {
    const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
    let retVal = "";
    for (let i = 0; i < length; ++i) {
      retVal += charset.charAt(Math.floor(Math.random() * charset.length));
    }
    return retVal;
  };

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
          template_id: "template_1syhfin", 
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
    if (!formData.name.trim() || !formData.email.trim() || !formData.phone.trim() || !formData.patientId.trim()) {
      showNotify("Missing Fields", "Please complete all fields.");
      return false;
    }
    if (!emailRegex.test(formData.email.trim())) {
      showNotify("Invalid Email", "Please enter a valid email.");
      return false;
    }
    return true;
  };

  const registerPatient = async () => {
    if (!validate()) return;
    
    setIsSaving(true);
    setServerError(false);

    const online = await checkConnection();
    if (!online) {
      setIsSaving(false);
      return; 
    }

    try {
      const formattedPatientId = formData.patientId.toUpperCase().trim();
      const tempPassword = generateRandomPassword();

      // --- STEP 1: GLOBAL UNIQUENESS CHECK ---
      const patientsRef = collection(db, "patient_details");
      const q = query(patientsRef, where("patientid", "==", formattedPatientId));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        showNotify("ID Taken", `The Patient ID "${formattedPatientId}" is already used.`);
        setIsSaving(false);
        return; 
      }

      // --- STEP 2: CREATE FIREBASE AUTH USER ---
      const userCredential = await createUserWithEmailAndPassword(
        auth, 
        formData.email.trim(), 
        tempPassword
      );
      const user = userCredential.user;

      // --- STEP 3: SAVE TO FIRESTORE (Global Patient Details) ---
      await addDoc(collection(db, "patient_details"), {
        uid: user.uid,
        patientname: formData.name.trim(),
        patientmail: formData.email.toLowerCase().trim(),
        mobile: formData.phone.trim(),
        patientid: formattedPatientId,
        status: "active",
        createdAt: serverTimestamp()
      });

      // --- STEP 4: SEND EMAIL ---
      await sendEmail({
        to_name: formData.name,
        to_email: formData.email.trim(),
        mobile: formData.phone.trim(),
        patientid: formattedPatientId,
        password: tempPassword,
      });

      showNotify("Success", "Patient registered and credentials emailed.");
      setFormData({ name: '', email: '', phone: '', patientId: '' });
      
    } catch (e) {
      console.error("Admission Error:", e);
      if (e.code === 'auth/email-already-in-use') {
        showNotify("Error", "This email is already registered.");
      } else {
        setServerError(true);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const renderInput = (label, icon, field, placeholder, keyboard = 'default') => (
    <View style={styles.inputContainer}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <View style={[styles.inputBox, { backgroundColor: theme.card, borderColor: focusedField === field ? '#ef4444' : theme.border, borderWidth: 1.5 }]}>
        <MaterialCommunityIcons name={icon} size={20} color={focusedField === field ? '#ef4444' : "#94a3b8"} />
        <TextInput
          placeholder={placeholder}
          placeholderTextColor="#94a3b8"
          value={formData[field]}
 importantForAutofill="no"  
           textContentType="none"
           autoComplete="off"
            importantForAccessibility="no-hide-descendants"
                      onChangeText={(val) => setFormData({...formData, [field]: val})}
          onFocus={() => setFocusedField(field)}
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
  if (serverError) return <ServerError onRetry={registerPatient} />;

  return (
    <SafeAreaView style={[styles.mainContainer, { backgroundColor: theme.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={[styles.card, { backgroundColor: theme.card, width: width > 768 ? 480 : width * 0.9 }]}>
            
            <View style={[styles.iconWrapper, { backgroundColor: '#ef444415' }]}>
              <MaterialCommunityIcons name="account-plus" size={36} color="#ef4444" />
            </View>
            
            <Text style={[styles.title, { color: theme.text }]}>Patient Admission</Text>
            <Text style={[styles.subtitle, { color: theme.subText }]}>Global Patient Entry Portal</Text>
            
            <View style={styles.form}>
              {renderInput("Patient Name", "account-outline", "name", "Full Name")}
              {renderInput("Patient Email", "email-outline", "email", "email@patient.com", "email-address")}
              {renderInput("Mobile Number", "phone-outline", "phone", "Primary Contact", "phone-pad")}
              {renderInput("Patient ID", "identifier", "patientId", "Unique Patient ID (e.g. P12345)")}

              <TouchableOpacity 
                style={[styles.saveBtn, {backgroundColor: '#ef4444'}]} 
                onPress={registerPatient} 
                disabled={isSaving}
              >
                {isSaving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Confirm Admission</Text>}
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
  subtitle: { fontSize: 14, textAlign: 'center', marginBottom: 20, fontWeight: '600' },
  form: { width: '100%' },
  inputContainer: { marginBottom: 18 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 8, marginLeft: 4 },
  inputBox: { height: 58, borderRadius: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15 },
  input: { flex: 1, marginLeft: 10, fontSize: 16 ,...Platform.OS==="web"?{outlineStyle:"none"}:{}},
  saveBtn: { height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginTop: 15 },
  saveText: { color: '#fff', fontSize: 17, fontWeight: '700' }
});

export default AddPatient;