import React, { useState, useEffect, useCallback } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  ActivityIndicator, Alert, ScrollView, Platform,
  useWindowDimensions, useColorScheme, KeyboardAvoidingView
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import NetInfo from "@react-native-community/netinfo";
import AsyncStorage from '@react-native-async-storage/async-storage'; // Added for session management
import { db } from '../../doctorauthentication/firebase'; 
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { themes } from "../../constants/themes";

import Loading from "../components/loading"; 
import NoInternet from "../components/nointernet";
import ServerError from "../components/servererror";

const PatientDetailsView = () => {
  const { width } = useWindowDimensions();
  const colorScheme = useColorScheme();
  const theme = themes[colorScheme] ?? themes.light;

  const [patientIdSearch, setPatientIdSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [patientData, setPatientData] = useState(null);
  const [prescriptions, setPrescriptions] = useState([]);
  const [isOnline, setIsOnline] = useState(null);
  const [serverError, setServerError] = useState(false);
  const [isselected, setisselected] = useState(false);

  // Session state to store pulled values
  const [session, setSession] = useState({ id: null, hospitalId: null });
  const [isReady, setIsReady] = useState(false);

  // --- Internet Verification Logic ---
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
    // 1. Load session data from AsyncStorage on mount
    const loadSession = async () => {
      try {
        const storedData = await AsyncStorage.getItem('userSession');
        if (storedData) {
          const parsed = JSON.parse(storedData);
          setSession({ id: parsed.uid, hospitalId: parsed.hospitalId });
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

  // --- Search Logic with Connection Check ---
  const handleSearch = async () => {
    if (!patientIdSearch.trim()) {
      const msg = "Please enter Patient ID";
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert("Required", msg);
      return;
    }

    setLoading(true);
    setServerError(false);

    const online = await checkConnection();
    if (!online) {
      setLoading(false);
      return; 
    }

    try {
      setPatientData(null);
      setPrescriptions([]);

      // Fetch Patient Info
      const pQuery = query(
        collection(db, "patient_details"), 
        where("patientid", "==", patientIdSearch.trim().toUpperCase())
      );
      const pSnap = await getDocs(pQuery);

      if (pSnap.empty) {
        const msg = "No patient found with this ID.";
        Platform.OS === 'web' ? window.alert(msg) : Alert.alert("Not Found", msg);
        setLoading(false);
        return;
      }

      const pDoc = pSnap.docs[0];
      setPatientData(pDoc.data());

      // Fetch Prescriptions (Medication History)
      const presRef = collection(db, "patient_details", pDoc.id, "prescriptions");
      const presQuery = query(presRef, orderBy("createdAt", "desc"));
      const presSnap = await getDocs(presQuery);

      const presList = presSnap.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setPrescriptions(presList);

    } catch (error) {
      console.error("Search Error:", error);
      setServerError(true);
    } finally {
      setLoading(false);
    }
  };

  const isMedicationCompleted = (createdAt, durationDays) => {
    if (!createdAt) return false;
    const createdDate = createdAt.toDate();
    const daysToAdd = parseInt(durationDays) || 0;
    const expiryDate = new Date(createdDate);
    expiryDate.setDate(expiryDate.getDate() + daysToAdd);
    
    return new Date() > expiryDate;
  };

  // Show loading while checking internet or pulling session
  if (isOnline === null || !isReady) return <Loading />;
  if (isOnline === false) return <NoInternet checkConnection={checkConnection} />;
  if (serverError) return <ServerError onRetry={handleSearch} />;

  return (
    <View 
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={[styles.content, { flexGrow: 1 }]} showsVerticalScrollIndicator={false} style={{ backgroundColor: theme.background }}>
        
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>Patient Records</Text>
          <Text style={[styles.subtitle, { color: theme.subText }]}>Verify history and tablet usage status</Text>
        </View>

        <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={[styles.inputContainer, { backgroundColor: theme.background, borderColor: isselected ? '#10b981' : theme.border }]}>
            <Ionicons name="person-outline" size={20} color="#10b981" style={styles.inputIcon} />
            <TextInput 
              style={[styles.input, { color: theme.text }]}
              placeholder="Enter Patient ID "
              placeholderTextColor="#94a3b8"
 importantForAutofill="no"  
           textContentType="none"
           autoComplete="off"
            importantForAccessibility="no-hide-descendants"
                          value={patientIdSearch}
              onFocus={() => setisselected(true)}
              onBlur={() => setisselected(false)}
              onChangeText={setPatientIdSearch}
              autoCapitalize="characters"
              underlineColorAndroid="transparent"
              {...(Platform.OS === 'web' && { outlineStyle: 'none' })}
            />
          </View>
          <TouchableOpacity 
            style={[styles.searchBtn, loading && { opacity: 0.7 }]} 
            onPress={handleSearch} 
            disabled={loading}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.searchBtnText}>Search Records</Text>}
          </TouchableOpacity>
        </View>

        {patientData && (
          <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.patientProfile}>
              <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
                <Text style={styles.avatarText}>{patientData.patientname ? patientData.patientname[0].toUpperCase() : 'P'}</Text>
              </View>
              <View>
                <Text style={[styles.pName, { color: theme.text }]}>{patientData.patientname}</Text>
                <Text style={[styles.pId, { color: theme.subText }]}>{patientData.patientid}</Text>
              </View>
            </View>
            <View style={[styles.contactRow , { overflow: 'hidden' }]}>
              <Text style={{ color: theme.text, fontSize: 13 }} numberOfLines={1}>✉️ {patientData.patientmail}</Text>
            </View>
            <View style={[styles.contactRow, { overflow: 'hidden' }]}>
              <Text style={{ color: theme.text, fontSize: 13 }}>📞 {patientData.mobile}</Text>
            </View>
          </View>
        )}

        {prescriptions.map((pres) => (
          <View key={pres.id} style={[styles.presCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.presHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.diagTitle}>DIAGNOSIS</Text>
                <Text style={[styles.diagValue, { color: theme.text }]}>{pres.diagnosis}</Text>
              </View>
              <Text style={[styles.dateText, { color: theme.text }]} >
                {pres.createdAt?.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
              </Text>
            </View>
            
            {pres.medications?.map((med, mIdx) => {
              const completed = isMedicationCompleted(pres.createdAt, med.duration);
              return (
                <View key={mIdx} style={[styles.medRow, completed && styles.completedMed, { borderBottomColor: theme.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.medName, { color: theme.text }]}>{med.name}</Text>
                    <Text style={{ color: theme.subText, fontSize: 12, fontWeight: '700' }}>Dosage : {med.dosage}      • {med.duration} Days</Text>
                  </View>
                  {completed ? (
                    <View style={styles.statusBadgeCompleted}>
                      <Ionicons name="checkmark-done" size={14} color={theme.text} />
                      <Text style={[styles.statusTextCompleted, { color: theme.text }]}>Finished</Text>
                    </View>
                  ) : (
                    <View style={styles.statusBadgeActive}>
                      <Text style={styles.statusTextActive}>In Progress</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, paddingTop: Platform.OS === 'ios' ? 60 : 40, paddingBottom: 40 },
  header: { marginBottom: 20 },
  title: { fontSize: 28, fontWeight: '900', letterSpacing: -0.5 },
  subtitle: { fontSize: 14, opacity: 0.7, marginTop: 4 },
  searchBox: { padding: 20, borderRadius: 25, borderWidth: 1, elevation: 4, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', borderRadius: 15, paddingHorizontal: 15, borderWidth: 1.5 },
  input: { flex: 1, height: 50, fontWeight: '600', fontSize: 15,...(Platform.OS === 'web' ? { outlineStyle: "none" } : {})  },
  inputIcon: { marginRight: 10 },
  searchBtn: { backgroundColor: '#10b981', height: 52, borderRadius: 15, justifyContent: 'center', alignItems: 'center', marginTop: 15 },
  searchBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  infoCard: { marginTop: 20, padding: 20, borderRadius: 22, borderWidth: 1 },
  patientProfile: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 54, height: 54, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  avatarText: { color: '#fff', fontSize: 22, fontWeight: 'bold' },
  pName: { fontSize: 20, fontWeight: '800' },
  pId: { fontSize: 13, fontWeight: '600' },
  contactRow: { marginTop: 15, flexDirection: 'row', opacity: 0.8, alignItems: 'center' },
  presCard: { marginTop: 15, padding: 18, borderRadius: 22, borderWidth: 1, elevation: 1 },
  presHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 10 },
  diagTitle: { fontSize: 10, fontWeight: '900', color: '#10b981', letterSpacing: 1 },
  diagValue: { fontSize: 16, fontWeight: '700', marginTop: 2 },
  medRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1 },
  completedMed: { opacity: 0.35 },
  medName: { fontWeight: '700', fontSize: 15 },
  statusBadgeActive: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: '#dcfce7' },
  statusTextActive: { fontSize: 10, fontWeight: '800', color: '#166534', textTransform: 'uppercase' },
  statusBadgeCompleted: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: '#f1f5f9' },
  statusTextCompleted: { fontSize: 10, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginLeft: 4 },
  dateText: { fontSize: 12, fontWeight: '700', opacity: 0.5 }
});

export default PatientDetailsView;