import React, { useState, useEffect, useCallback } from "react";
import { 
  View, 
  Text, 
  TouchableOpacity, 
  StyleSheet, 
  ScrollView, 
  useColorScheme, 
  Platform, 
  Alert,
  SafeAreaView,
  Modal
} from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { useRouter } from "expo-router"; 
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from 'expo-status-bar';
import { themes } from "../constants/themes";
import AsyncStorage from '@react-native-async-storage/async-storage'; 

import Loading from "./components/loading"; 
import NoInternet from "./components/nointernet"; 

const ManagerDashboard = () => {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const theme = themes[colorScheme] ?? themes.light;

  const [session, setSession] = useState({ id: null, hospitalId: "Loading..." });
  const [isOnline, setIsOnline] = useState(null);
  const [selectedTab, setSelectedTab] = useState("Doctors"); 
  const [isReady, setIsReady] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const isWeb = Platform.OS === 'web';

  // --- 1. Load Session (To get Hospital ID) ---
  useEffect(() => {
    const loadSession = async () => {
      try {
        const storedData = await AsyncStorage.getItem('userSession');
        if (storedData) {
          const parsed = JSON.parse(storedData);
          setSession({ id: parsed.uid, hospitalId: parsed.hospitalId });
          setIsReady(true);
        } else {
          // If storage is empty, we send them to login
          router.replace("/login");
        }
      } catch (e) {
        console.error("Session load error", e);
      }
    };
    loadSession();
  }, []);

  // --- 2. Connectivity Logic ---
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

  useEffect(() => {
    checkConnection();
    const unsubscribe = NetInfo.addEventListener(async (state) => {
      let online = state.isConnected === true;
      if (online) online = await checkweb();
      setIsOnline(online);
    });
    return () => unsubscribe();
  }, [checkConnection]);

  // --- 3. Navigation ---
  const handleNavigation = async (pathname) => {
    const online = await checkConnection();
    if (online) {
      setShowSettings(false); 
      router.push(pathname); 
    } else {
      const msg = "Please check your internet connection.";
      isWeb ? window.alert(msg) : Alert.alert("Offline", msg);
    }
  };

  if (isOnline === null || !isReady) return <Loading />;
  if (isOnline === false) return <NoInternet checkConnection={checkConnection} />;

  const tabs = [
    { name: "Doctors", icon: "medical" },
    { name: "Patients", icon: "people" },
  ];

  const renderTabs = (layoutType) => (
    <View style={[
      layoutType === 'bottom' ? styles.bottomTabContainer : styles.topTabContainer, 
      { backgroundColor: theme.card, borderTopColor: theme.border, borderBottomColor: theme.border }
    ]}>
      <SafeAreaView edges={['bottom']} style={styles.safeTabArea}>
        {tabs.map((tab) => (
          <TouchableOpacity 
            key={tab.name} 
            onPress={() => setSelectedTab(tab.name)}
            style={[styles.tabButton, !isWeb && styles.mobileTabButton, isWeb && selectedTab === tab.name && { borderBottomColor: theme.primary, borderBottomWidth: 3 }]}
          >
            {!isWeb && (
              <Ionicons 
                name={selectedTab === tab.name ? tab.icon : `${tab.icon}-outline`} 
                size={24} 
                color={selectedTab === tab.name ? theme.primary : theme.subText} 
              />
            )}
            <Text style={[styles.tabText, { color: selectedTab === tab.name ? theme.primary : theme.subText }]}>{tab.name}</Text>
          </TouchableOpacity>
        ))}
      </SafeAreaView>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar style="light" />
      
      <View style={[styles.header, { backgroundColor: theme.primary }]}>
        <View style={styles.headerTop}>
            <View style={{width: 40}} /> 
            <Text style={styles.title}>Hospital Portal</Text>
            <TouchableOpacity onPress={() => setShowSettings(true)} style={styles.settingsBtn}>
                <Ionicons name="settings-outline" size={26} color={theme.text} />
            </TouchableOpacity>
        </View>
        <View style={styles.idBadge}>
          <Text style={styles.subtitle}>Hospital ID: {session.hospitalId}</Text>
        </View>
      </View>

      {isWeb && renderTabs('top')}

      <ScrollView contentContainerStyle={{ paddingBottom: isWeb ? 40 : 120, paddingTop: 20 }}>
        <View style={styles.menuContainer}>
          {selectedTab === "Doctors" ? (
            <>
              <MenuButton title="Add New Doctor" icon="person-add" color="#3b82f6" bgColor="#3b82f615" onPress={() => handleNavigation("/adddoctor")} theme={theme} />
              <MenuButton title="Manage Doctors" icon="list" color="#10b981" bgColor="#10b98115" onPress={() => handleNavigation("/myhospitaldoctors")} theme={theme} />
              <MenuButton title="Search & Edit Doctors" icon="create-outline" color="#f59e0b" bgColor="#f59e0b15" onPress={() => handleNavigation("/vieworremovedoctor")} theme={theme} />
            </>
          ) : (
            <>
              <MenuButton title="New Patient Registration" icon="person-add" color="#ef4444" bgColor="#ef444415" onPress={() => handleNavigation("/addpatient")} theme={theme} />
              <MenuButton title="Add Medication" icon="medkit" color="#6366f1" bgColor="#6366f115" onPress={() => handleNavigation("/addpresciption")} theme={theme} />
              <MenuButton title="Search Patient" icon="search" color="#64748b" bgColor="#64748b15" onPress={() => handleNavigation("/vieworremovepatient")} theme={theme} />
            </>
          )}
        </View>
      </ScrollView>

      {!isWeb && renderTabs('bottom')}

      <Modal visible={showSettings} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
                <View style={styles.modalHeader}>
                    <Text style={[styles.modalTitle, { color: theme.text }]}>Settings</Text>
                    <TouchableOpacity onPress={() => setShowSettings(false)}>
                        <Ionicons name="close" size={28} color={theme.text} />
                    </TouchableOpacity>
                </View>
                <View style={{ marginTop: 20 }}>
                                      <MenuButton title="Profile Info" icon="person-circle-outline" color="#3b82f6" bgColor="#3b82f615" onPress={() => handleNavigation("/profile")} theme={theme} />
                    <MenuButton title="Change Password" icon="lock-closed" color="#8b5cf6" bgColor="#8b5cf615" onPress={() => handleNavigation("/changepassword")} theme={theme} />
                    <MenuButton title="Terms & Policy" icon="shield-checkmark" color="#475569" bgColor="#47556915" onPress={() => handleNavigation("/terms")} theme={theme} />
                    <MenuButton title="Logout" icon="log-out" color="#ef4444" bgColor="#ef444415" onPress={() => handleNavigation("/logout")} theme={theme} />
                </View>
            </View>
        </View>
      </Modal>
    </View>
  );
};

const MenuButton = ({ title, icon, color, bgColor, onPress, theme }) => (
  <TouchableOpacity style={[styles.button, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={onPress}>
    <View style={[styles.iconCircle, { backgroundColor: bgColor }]}>
      <Ionicons name={icon} size={24} color={color} />
    </View>
    <Text style={[styles.buttonText, { color: theme.text }]}>{title}</Text>
    <Ionicons name="chevron-forward" size={20} color={theme.subText} />
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  header: { 
    paddingTop: Platform.OS === 'ios' ? 60 : 50, 
    paddingBottom: 25, 
    alignItems: "center", 
    borderBottomLeftRadius: 32, 
    borderBottomRightRadius: 32 
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingHorizontal: 20 },
  title: { fontSize: 20, fontWeight: "900", color: "#fff" },
  settingsBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  idBadge: { backgroundColor: 'rgba(255, 255, 255, 0.2)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, marginTop: 10 },
  subtitle: { fontSize: 13, color: "#fff", fontWeight: "700" },
  topTabContainer: { flexDirection: "row", borderBottomWidth: 1 },
  bottomTabContainer: { position: 'absolute', bottom: 0, left: 0, right: 0, borderTopWidth: 1, paddingBottom: Platform.OS === 'ios' ? 25 : 10 },
  safeTabArea: { flexDirection: "row", justifyContent: "space-around", width: '100%' },
  tabButton: { paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  mobileTabButton: { flex: 1 },
  tabText: { fontSize: 11, fontWeight: "800", marginTop: 4 },
  menuContainer: { paddingHorizontal: 20 },
  button: { flexDirection: "row", alignItems: "center", padding: 18, borderRadius: 24, marginBottom: 14, borderWidth: 1 },
  iconCircle: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  buttonText: { flex: 1, fontSize: 16, fontWeight: "700", marginLeft: 15 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, minHeight: 400 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 24, fontWeight: '900' }
});

export default ManagerDashboard;