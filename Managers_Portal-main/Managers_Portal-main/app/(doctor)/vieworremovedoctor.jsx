import React, { useState, useEffect, useCallback } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TextInput, 
  TouchableOpacity, 
  ActivityIndicator, 
  Alert, 
  ScrollView,
  Platform,
  useColorScheme,
  KeyboardAvoidingView
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import NetInfo from "@react-native-community/netinfo";
import AsyncStorage from '@react-native-async-storage/async-storage'; 
import { db } from '../../doctorauthentication/firebase'; 
import { collection, query, where, getDocs, doc, deleteDoc } from 'firebase/firestore';
import { themes } from "../../constants/themes";

// UI Components
import Loading from "../components/loading"; 
import NoInternet from "../components/nointernet";
import ServerError from "../components/servererror";

const ViewOrRemove = () => {
  const colorScheme = useColorScheme();
  const theme = themes[colorScheme] ?? themes.light;

  // --- States ---
  const [docIdSearch, setDocIdSearch] = useState('');
  const [isselected, setisselected] = useState('');
  const [loading, setLoading] = useState(false);
  const [doctorData, setDoctorData] = useState(null);
  const [isOnline, setIsOnline] = useState(null);
  const [serverError, setServerError] = useState(false);

  // --- Session & Readiness state ---
  const [session, setSession] = useState({ uid: null, hospitalId: null });
  const [isReady, setIsReady] = useState(false);

  // --- Internet Check ---
  const checkweb = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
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

  // --- Load Session & Setup Connectivity ---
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

  // --- Permission Logic ---
  const canManage = doctorData && session.hospitalId && 
    String(doctorData.hospitalid).trim().toUpperCase() === String(session.hospitalId).trim().toUpperCase();

  // --- Search Logic ---
  const handleSearch = async () => {
    if (!docIdSearch.trim()) {
      const msg = "Please enter a Doctor ID.";
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert("Input Required", msg);
      return;
    }

    setLoading(true);
    setServerError(false);
    setDoctorData(null); 

    const online = await checkConnection();
    if (!online) {
      setLoading(false);
      return; 
    }

    try {
      const q = query(
        collection(db, "doctor_details"), 
        where("doctorid", "==", docIdSearch.trim().toUpperCase())
      );

      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        const msg = "No doctor found with this ID.";
        Platform.OS === 'web' ? window.alert(msg) : Alert.alert("Not Found", msg);
      } else {
        const docRes = querySnapshot.docs[0];
        setDoctorData({ ...docRes.data(), firebaseId: docRes.id });
      }
    } catch (error) {
      console.error("Search Error:", error);
      setServerError(true);
    } finally {
      setLoading(false);
    }
  };

  // --- Delete Logic ---
  const executeDelete = async () => {
    setLoading(true);
    const online = await checkConnection();
    if (!online) {
      setLoading(false);
      return;
    }

    try {
      await deleteDoc(doc(db, "doctor_details", doctorData.firebaseId));
      const successMsg = `Dr. ${doctorData.doctorname} has been removed from the registry.`;
      Platform.OS === 'web' ? window.alert(successMsg) : Alert.alert("Deleted", successMsg);
      setDoctorData(null); 
      setDocIdSearch('');
    } catch (error) {
      setServerError(true);
    } finally {
      setLoading(false);
    }
  };

  const confirmDelete = () => {
    const confirmMsg = `Are you sure you want to permanently delete the record for Dr. ${doctorData.doctorname}? This action cannot be undone.`;
    if (Platform.OS === 'web') {
      if (window.confirm(confirmMsg)) executeDelete();
    } else {
      Alert.alert("Confirm Deletion", confirmMsg, [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: executeDelete }
      ]);
    }
  };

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
          <Text style={[styles.title, { color: theme.text }]}>Identity Check</Text>
          <Text style={[styles.subtitle, { color: theme.subText }]}>Verify or remove records from the global registry</Text>
        </View>

        <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={[styles.inputContainer, { backgroundColor: theme.background, borderColor: isselected === "did" ? theme.primary : theme.border }]}>
            <Ionicons name="search" size={20} color={theme.primary} style={styles.inputIcon} />
            <TextInput 
              style={[styles.input, { color: theme.text }]}
              placeholder="ENTER DOCTOR ID"
              placeholderTextColor="#94a3b8"
              value={docIdSearch}
              onFocus={() => setisselected("did")}
              onBlur={() => setisselected("")}
              onChangeText={setDocIdSearch}
              importantForAutofill="no"
              textContentType="none" 
              autoComplete="off"  
              importantForAccessibility="no-hide-descendants"
              autoCapitalize="characters"
              returnKeyType="search"
              onSubmitEditing={handleSearch}
              {...(Platform.OS === 'web' && { outlineStyle: 'none' })}
            />
          </View>

          <TouchableOpacity 
            style={[styles.searchBtn, { backgroundColor: theme.primary }, loading && styles.disabledBtn]} 
            onPress={handleSearch} 
            disabled={loading}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.searchBtnText}>Locate Profile</Text>}
          </TouchableOpacity>
        </View>

        {doctorData && (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.avatar, { backgroundColor: theme.primary + '20' }]}>
                <Text style={[styles.avatarText, { color: theme.primary }]}>
                  {doctorData.doctorname?.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: theme.text }]}>{doctorData.doctorname}</Text>
                <Text style={[styles.email, { color: theme.subText }]}>{doctorData.doctormail}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: '#22c55e20' }]}>
                <Text style={styles.statusText}>VERIFIED</Text>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.infoGrid}>
              <InfoItem label="Doctor ID" value={doctorData.doctorid} theme={theme} />
              <InfoItem label="Hospital ID" value={doctorData.hospitalid} theme={theme} />
              <InfoItem label="Contact" value={doctorData.mobile || '---'} theme={theme} />
              <InfoItem label="Speciality" value={doctorData.speciality || 'General'} theme={theme} />
            </View>

            {canManage ? (
              <TouchableOpacity 
                style={[styles.deleteBtn, loading && { opacity: 0.7 }]} 
                onPress={confirmDelete} 
                disabled={loading}
              >
                {loading ? <ActivityIndicator color="#fff" /> : (
                  <>
                    <Ionicons name="trash-outline" size={18} color="#fff" />
                    <Text style={styles.deleteBtnText}>Revoke Registration</Text>
                  </>
                )}
              </TouchableOpacity>
            ) : (
              <View style={[styles.restrictedBadge, { backgroundColor: theme.background }]}>
                <Ionicons name="lock-closed" size={16} color="#94a3b8" />
                <Text style={styles.restrictedText}>
                   Management restricted to {doctorData.hospitalid}
                </Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const InfoItem = ({ label, value, theme }) => (
  <View style={styles.infoItem}>
    <Text style={[styles.label, { color: theme.subText }]}>{label}</Text>
    <Text style={[styles.value, { color: theme.text }]}>{value}</Text>
  </View>
);

export default ViewOrRemove;

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, paddingTop: Platform.OS === 'ios' ? 70 : 60 },
  header: { marginBottom: 30 },
  title: { fontSize: 34, fontWeight: '900', letterSpacing: -1 },
  subtitle: { fontSize: 15, fontWeight: '500', marginTop: 5, opacity: 0.7 },
  searchBox: { padding: 24, borderRadius: 32, borderWidth: 1, elevation: 4, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 15 },
  inputContainer: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, marginBottom: 15, paddingHorizontal: 16, borderWidth: 1.5 },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, height: 60, fontSize: 16, fontWeight: '700', ...(Platform.OS === 'web' ? { outlineStyle: "none" } : {})  },
  searchBtn: { height: 60, borderRadius: 18, justifyContent: 'center', alignItems: 'center', elevation: 2 },
  searchBtnText: { color: '#fff', fontWeight: '800', fontSize: 16, letterSpacing: 0.5 },
  card: { marginTop: 30, borderRadius: 32, padding: 25, borderWidth: 1, elevation: 5, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 20 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  avatar: { width: 60, height: 60, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  avatarText: { fontSize: 26, fontWeight: '900' },
  name: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  email: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start', marginLeft: 'auto' },
  statusText: { color: '#22c55e', fontSize: 10, fontWeight: '900' },
  divider: { height: 1, marginVertical: 25, opacity: 0.5 },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  infoItem: { width: '50%', marginBottom: 20 },
  label: { fontWeight: '800', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 6 },
  value: { fontWeight: '800', fontSize: 16 },
  deleteBtn: { backgroundColor: '#ef4444', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', height: 60, borderRadius: 18, marginTop: 10 },
  deleteBtnText: { color: '#fff', fontWeight: '800', fontSize: 16, marginLeft: 10 },
  restrictedBadge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 20, borderRadius: 18, marginTop: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: '#94a3b840' },
  restrictedText: { color: '#94a3b8', fontSize: 12, fontWeight: '700', marginLeft: 10, textAlign: 'center' },
  disabledBtn: { opacity: 0.8 }
});