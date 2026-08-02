import React, { useState, useEffect, useCallback } from "react";
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  Alert, 
  ActivityIndicator, 
  Platform,
  useColorScheme 
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import NetInfo from "@react-native-community/netinfo";
import AsyncStorage from '@react-native-async-storage/async-storage'; 
import { db } from "../../doctorauthentication/firebase"; 
import { collection, query, where, onSnapshot, doc, deleteDoc } from "firebase/firestore";
import { themes } from "../../constants/themes";

// UI Components
import Loading from "../components/loading"; 
import NoInternet from "../components/nointernet";
import ServerError from "../components/servererror";

const MyRegistrations = () => {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const theme = themes[colorScheme] ?? themes.light;

  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(null);
  const [serverError, setServerError] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  // --- Session & Readiness state ---
  const [session, setSession] = useState({ uid: null, hospitalId: null });
  const [isReady, setIsReady] = useState(false);

  // --- Network Connectivity ---
  const checkweb = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      await fetch("https://8.8.8.8", { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
      return true;
    } catch { return false; } finally { clearTimeout(timer); }
  };

  const checkConnection = useCallback(async () => {
    const state = await NetInfo.fetch();
    let status = state.isConnected === true;
    if (status) status = await checkweb();
    setIsOnline(status);
    return status;
  }, []);

  // --- Load Session & Network Setup ---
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

  // --- Real-time Firestore Listener ---
  useEffect(() => {
    // Only start listener if session is ready and we have a hospitalId
    if (!isReady || !session.hospitalId || isOnline === false) {
      if (isReady) setLoading(false);
      return;
    }
    
    setLoading(true);

    const q = query(
      collection(db, "doctor_details"), 
      where("hospitalid", "==", session.hospitalId.toUpperCase().trim()) 
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const doctorsList = querySnapshot.docs.map(doc => ({ 
        ...doc.data(), 
        id: doc.id 
      }));
      setDoctors(doctorsList);
      setServerError(false);
      setLoading(false);
    }, (error) => {
      console.error("Firestore Error:", error);
      if (isOnline) setServerError(true);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [session.hospitalId, isOnline, isReady, retryCount]);

  // --- Firestore Delete Logic ---
  const handleDelete = (item) => {
    const msg = `Are you sure you want to remove Dr. ${item.doctorname}?`;
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) executeDelete(item.id);
    } else {
      Alert.alert("Confirm Delete", msg, [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => executeDelete(item.id) },
      ]);
    }
  };

  const executeDelete = async (docId) => {
    setIsDeleting(true);
    const online = await checkConnection();
    if (!online) {
      setIsDeleting(false);
      Alert.alert("Offline", "You need an internet connection to delete records.");
      return; 
    }

    try {
      await deleteDoc(doc(db, "doctor_details", docId));
      if (Platform.OS === 'web') window.alert("Record deleted.");
    } catch (error) {
      console.error("Delete Error:", error);
      Alert.alert("Error", "Could not delete record. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  if (isOnline === null || !isReady || (loading && isOnline && !serverError)) return <Loading />;
  if (isOnline === false) return <NoInternet checkConnection={checkConnection} />;
  if (serverError) return <ServerError onRetry={() => {
    setLoading(true);
    checkConnection();
    setRetryCount(c => c + 1);
  }} />;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <View style={styles.titleContainer}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Hospital Records</Text>
          <Text style={[styles.headerSubTitle, { color: theme.primary }]}>
            FACILITY: {session.hospitalId?.toUpperCase()}
          </Text>
        </View>
        <View style={[styles.countBadge, { backgroundColor: theme.primary }]}>
          {isDeleting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.countText}>{doctors.length}</Text>}
        </View>
      </View>

      <View style={styles.content}>
        <View style={[styles.tableCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={[styles.tableHeader, { backgroundColor: theme.background, borderBottomColor: theme.border }]}>
            <Text style={[styles.columnLabel, { flex: 2 }]}>DOCTOR / EMAIL</Text>
            <Text style={[styles.columnLabel, { flex: 1 }]}>DOC ID</Text>
            <Text style={[styles.columnLabel, { flex: 0.4, textAlign: 'right' }]}>ACT</Text>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {doctors.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="folder-open-outline" size={50} color={theme.subText} />
                <Text style={[styles.emptyText, { color: theme.subText }]}>No registrations found.</Text>
              </View>
            ) : (
              doctors.map((item, index) => (
                <View key={item.id} style={[styles.row, { borderBottomColor: theme.border }, index === doctors.length - 1 && { borderBottomWidth: 0 }]}>
                  <View style={{ flex: 2 }}>
                    <Text style={[styles.nameText, { color: theme.text }]} numberOfLines={1}>{item.doctorname || "Unnamed"}</Text>
                    <Text style={[styles.mailText, { color: theme.subText }]} numberOfLines={1}>{item.doctormail}</Text>
                  </View>
                  
                  <Text style={[styles.docIdText, { flex: 1, color: theme.text }]} numberOfLines={1}>
                    {item.doctorid || "---"}
                  </Text>

                  <View style={[styles.actionWrapper, { flex: 0.4 }]}>
                    <TouchableOpacity 
                      disabled={isDeleting}
                      onPress={() => handleDelete(item)} 
                      style={[styles.deleteButton, { backgroundColor: '#ef444415' }]}
                    >
                      <Ionicons name="trash-outline" size={18} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </View>
  );
};

// ... Styles remain the same ...
const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { 
    flexDirection: "row", 
    alignItems: "center", 
    paddingTop: Platform.OS === 'ios' ? 60 : 50, 
    paddingHorizontal: 20, 
    paddingBottom: 20, 
    borderBottomWidth: 1,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10
  },
  titleContainer: { flex: 1 },
  headerTitle: { fontSize: 22, fontWeight: "900", letterSpacing: -0.5 },
  headerSubTitle: { fontSize: 12, fontWeight: "700", marginTop: 2, opacity: 0.8 },
  countBadge: { minWidth: 32, height: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderRadius: 10 },
  countText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  content: { flex: 1, padding: 16 },
  tableCard: { flex: 1, borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  tableHeader: { flexDirection: "row", paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1 },
  columnLabel: { color: "#94a3b8", fontWeight: "800", fontSize: 11, letterSpacing: 0.5 },
  row: { flexDirection: "row", borderBottomWidth: 1, paddingVertical: 16, paddingHorizontal: 16, alignItems: "center" },
  nameText: { fontSize: 15, fontWeight: "700" },
  mailText: { fontSize: 12, fontWeight: "500", marginTop: 1 },
  docIdText: { fontSize: 14, fontWeight: "700", opacity: 0.9 },
  actionWrapper: { alignItems: "flex-end" },
  deleteButton: { height: 40, width: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emptyContainer: { alignItems: 'center', marginTop: 100, padding: 20 },
  emptyText: { marginTop: 15, fontWeight: '600', fontSize: 15 },
});

export default MyRegistrations;