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
import { collection, addDoc, serverTimestamp, query, where, getDocs, limit } from "firebase/firestore";
import { useRouter } from 'expo-router';

import Loading from "../components/loading"; 
import NoInternet from "../components/nointernet";
import ServerError from "../components/servererror";

const AddPrescription = () => { 
  const router = useRouter();
  const { width } = useWindowDimensions();
  const colorScheme = useColorScheme();
  const theme = themes[colorScheme] ?? themes.light;

  const [isOnline, setIsOnline] = useState(null);
  const [isSaving, setIsSaving] = useState(false); 
  const [serverError, setServerError] = useState(false);
  const [focusedField, setFocusedField] = useState(null); 
  
  const [session, setSession] = useState({ id: null, hospitalId: null });
  const [isReady, setIsReady] = useState(false);

  const [formData, setFormData] = useState({
    patientId: '',
    doctorId: '', 
    diagnosis: '',
    tablets: [{ name: '', dosage: '', duration: '' }] 
  });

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

  useEffect(() => {
    const loadSession = async () => {
      try {
        const storedData = await AsyncStorage.getItem('userSession');
        if (storedData) {
          const parsed = JSON.parse(storedData);
          setSession({ id: parsed.uid, hospitalId: parsed.hospitalId });
        }
      } catch (e) {
        console.error("Session load error", e);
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

  const showNotify = (title, msg) => {
    Platform.OS === 'web' ? window.alert(`${title}: ${msg}`) : Alert.alert(title, msg);
  };

  const validate = () => {
  // 1. Basic field check
  if (!formData.doctorId.trim() || !formData.patientId.trim() || !formData.diagnosis.trim()) {
    showNotify("Missing Fields", "Please fill in all basic details.");
    return false;
  }

  const dosageRegex = /^\d+-\d+-\d+$/;

  for (let i = 0; i < formData.tablets.length; i++) {
    const tablet = formData.tablets[i];
    const tabletNum = i + 1;

    if (!tablet.name.trim()) {
      showNotify(`Medicine #${tabletNum}`, "Please enter the medicine name.");
      return false;
    }

    if (!dosageRegex.test(tablet.dosage.trim())) {
      showNotify(`Medicine #${tabletNum}`, "Dosage must be in format number-number-number (e.g., 1-0-1).");
      return false;
    }

    if (isNaN(tablet.duration) || !tablet.duration.trim()) {
      showNotify(`Medicine #${tabletNum}`, "Days must be a numeric value.");
      return false;
    }
  }

  return true;
};

  const savePrescription = async () => {
    if (!validate()) {
      showNotify("Missing Fields", "Please fill in all details.");
      return;
    }

    setIsSaving(true);
    setServerError(false);

    const online = await checkConnection();
    if (!online) { setIsSaving(false); return; }

    try {
      // 1. SEARCH: Check if Patient ID exists
      const pId = formData.patientId.toUpperCase().trim();
      const patientsRef = collection(db, "patient_details");
      const pq = query(patientsRef, where("patientid", "==", pId), limit(1));
      const pSnap = await getDocs(pq);

      if (pSnap.empty) {
        showNotify("Error", "Patient ID not found in database.");
        setIsSaving(false); return;
      }
      const patientDocDbId = pSnap.docs[0].id;

      // 2. SEARCH: Check if Doctor ID exists
      const dId = formData.doctorId.trim().toUpperCase();
      const doctorsRef = collection(db, "doctor_details"); 
      const dq = query(doctorsRef, where("doctorid", "==", dId), limit(1));
      const dSnap = await getDocs(dq);

      if (dSnap.empty) {
        showNotify("Error", "Doctor ID not found.");
        setIsSaving(false); return;
      }

      const doctorData = dSnap.docs[0].data();

      // 3. CHECK: Doctor's hospitalId must match stored session hospitalId
      // Normalizing both to uppercase to prevent case-sensitivity issues
      if (doctorData.hospitalid?.toUpperCase() !== session.hospitalId?.toUpperCase()) {
        showNotify("Unauthorized", "This doctor is not registered at your current hospital.");
        setIsSaving(false); return;
      }

      // 4. SAVE TO NESTED SUBCOLLECTION
      const subColRef = collection(db, "patient_details", patientDocDbId, "prescriptions");

      await addDoc(subColRef, {
        diagnosis: formData.diagnosis.trim(),
        medications: formData.tablets,
        prescribedBy: dId,
        recordedBy:session.id,
        createdAt: serverTimestamp()
      });

      showNotify("Success", "Prescription saved successfully.");
      
      setFormData({
        doctorId: '', 
        patientId: '', 
        diagnosis: '',
        tablets: [{ name: '', dosage: '', duration: '' }]
      });

    } catch (e) {
      console.error("Save error:", e);
      setServerError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const addTabletRow = () => {
    setFormData({
      ...formData,
      tablets: [...formData.tablets, { name: '', dosage: '', duration: '' }]
    });
  };

  const updateTablet = (index, field, value) => {
    const newTablets = [...formData.tablets];
    newTablets[index][field] = value;
    setFormData({ ...formData, tablets: newTablets });
  };

  const removeTabletRow = (index) => {
    if (formData.tablets.length > 1) {
      const newTablets = formData.tablets.filter((_, i) => i !== index);
      setFormData({ ...formData, tablets: newTablets });
    }
  };

  const getInputStyle = (id) => [
    styles.inputBox, 
    { 
      backgroundColor: theme.background, 
      color: theme.text, 
      borderColor: focusedField === id ? '#10b981' : theme.border,
      borderWidth: focusedField === id ? 2 : 1.5,
    }
  ];

  if (isOnline === null || !isReady) return <Loading />;
  if (isOnline === false) return <NoInternet checkConnection={checkConnection} />;
  if (serverError) return <ServerError onRetry={savePrescription} />;

  return (
    <SafeAreaView style={[styles.mainContainer, { backgroundColor: theme.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={[styles.card, { backgroundColor: theme.card, width: width > 768 ? 500 : width * 0.92 }]}>
            
            <View style={styles.headerRow}>
              <MaterialCommunityIcons name="clipboard-text-outline" size={28} color="#10b981" />
              <Text style={[styles.title, { color: theme.text }]}>New Prescription</Text>
            </View>
            
            <View style={styles.form}>
              <View style={styles.row}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={[styles.label, { color: theme.text }]}>Patient ID</Text>
                  <TextInput 
                    style={getInputStyle('pid')}
                    placeholder="ID Number"
                    placeholderTextColor="#94a3b8"
                    value={formData.patientId}
 importantForAutofill="no"  
           textContentType="none"
           autoComplete="off"
            importantForAccessibility="no-hide-descendants"
                                onFocus={() => setFocusedField('pid')}
                    onBlur={() => setFocusedField(null)}
                    onChangeText={(val) => setFormData({...formData, patientId: val})}
                    autoCapitalize="characters"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: theme.text }]}>Doctor ID</Text>
                  <TextInput 
                    style={getInputStyle('did')}
                    placeholder="Doctor ID"
                    placeholderTextColor="#94a3b8"
                    value={formData.doctorId}
                    editable={true}
 importantForAutofill="no"  
           textContentType="none"
           autoComplete="off"
            importantForAccessibility="no-hide-descendants"
                                onFocus={() => setFocusedField('did')}
                    onBlur={() => setFocusedField(null)}
                    onChangeText={(val) => setFormData({...formData, doctorId: val})}
                    autoCapitalize="characters"
                  />
                </View>
              </View>

              <Text style={[styles.label, { color: theme.text, marginTop: 15 }]}>Diagnosis</Text>
              <TextInput 
                style={getInputStyle('diag')}
                placeholder="What is the condition?"
                placeholderTextColor="#94a3b8"
 importantForAutofill="no"  
           textContentType="none"
           autoComplete="off"
            importantForAccessibility="no-hide-descendants"
                            value={formData.diagnosis}
                onFocus={() => setFocusedField('diag')}
                onBlur={() => setFocusedField(null)}
                onChangeText={(val) => setFormData({...formData, diagnosis: val})}
              />

              <View style={styles.divider} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Medications</Text>
              
              {formData.tablets.map((tablet, index) => (
                <View key={index} style={[styles.tabletCard, { borderColor: theme.border, backgroundColor: theme.background + '40' }]}>
                  <View style={styles.tabletHeader}>
                    <Text style={[styles.itemLabel, { color: '#10b981' }]}>Medicine #{index + 1}</Text>
                    {formData.tablets.length > 1 && (
                      <TouchableOpacity onPress={() => removeTabletRow(index)} hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}>
                        <MaterialCommunityIcons name="delete-outline" size={22} color="#f87171" />
                      </TouchableOpacity>
                    )}
                  </View>

                  <TextInput 
                    style={[getInputStyle(`tName${index}`), { marginBottom: 12 }]}
                    placeholder="Tablet Name"
                    placeholderTextColor="#94a3b8"
 importantForAutofill="no"  
           textContentType="none"
           autoComplete="off"
            importantForAccessibility="no-hide-descendants"
                                value={tablet.name}
                    onChangeText={(v) => updateTablet(index, 'name', v)}
                  />

                  <View style={styles.row}>
                    <TextInput 
                      style={[getInputStyle(`tDosage${index}`), { flex: 2 ,width:'40%'}]}
                      placeholder="Dosage (1-0-1)"
                      placeholderTextColor="#94a3b8"
                      value={tablet.dosage}
 importantForAutofill="no"  
           textContentType="none"
           autoComplete="off"
            importantForAccessibility="no-hide-descendants"
                                  onChangeText={(v) => updateTablet(index, 'dosage', v)}
                    />
                    <TextInput 
                      style={[getInputStyle(`tDur${index}`), { flex: 1, marginLeft: 10 ,width:'40%'}]}
                      placeholder="Days"
 importantForAutofill="no"  
 keyboardType="numeric"
           textContentType="none"
           autoComplete="off"
            importantForAccessibility="no-hide-descendants"
                                  placeholderTextColor="#94a3b8"
                      value={tablet.duration}
                      onChangeText={(v) => updateTablet(index, 'duration', v)}
                    />
                  </View>
                </View>
              ))}

              <TouchableOpacity style={styles.addBtn} onPress={addTabletRow}>
                <MaterialCommunityIcons name="plus-circle-outline" size={22} color="#10b981" />
                <Text style={styles.addBtnText}>Add More Medicine</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.saveBtn} onPress={savePrescription} disabled={isSaving}>
                {isSaving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save Prescription</Text>}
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
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 30 },
  card: { padding: 24, borderRadius: 28, elevation: 10, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 20 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 25 },
  title: { fontSize: 24, fontWeight: '900', marginLeft: 10 },
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '800', marginBottom: 8, marginLeft: 4 },
  tabletHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  itemLabel: { fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1.5 },
  inputBox: { height: 50, borderRadius: 12, paddingHorizontal: 16, fontSize: 14, outlineStyle: 'none' },
  divider: { height: 1, backgroundColor: '#cbd5e1', marginVertical: 20, opacity: 0.3 },
  sectionTitle: { fontSize: 18, fontWeight: '800', marginBottom: 15 },
  tabletCard: { borderWidth: 1.5, borderRadius: 20, padding: 18, marginBottom: 15, borderStyle: 'solid' },
  addBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', marginTop: 10, padding: 10 },
  addBtnText: { color: '#10b981', fontWeight: '800', marginLeft: 8, fontSize: 15 },
  saveBtn: { height: 60, backgroundColor: '#10b981', borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 30, elevation: 4 },
  saveText: { color: '#fff', fontSize: 17, fontWeight: '900', letterSpacing: 0.5 }
});

export default AddPrescription;