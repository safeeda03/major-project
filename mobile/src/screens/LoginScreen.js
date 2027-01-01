import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useAuth } from '../context/AuthContext';
import { API } from '../services/api';

const LoginScreen = ({ navigation }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [role, setRole] = useState('worker');
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const [mode, setMode] = useState('login');
  const [code, setCode] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  function changeMode(next) {
    if (mode === 'login' && !identifier.includes('@')) setIdentifier('');
    setVisible(false);
    setPassword('');
    setConfirmPassword('');
    setCode('');
    setMode(next);
  }

  async function recover() {
    setLoading(true);
    const email = identifier.trim();
    try {
      if (mode === 'forgot') {
        const result = await API.auth.forgotPassword(email);
        setIdentifier(email);
        changeMode('reset');
        Alert.alert('Check your inbox', result.message);
      } else {
        const result = await API.auth.resetPassword({ email, code, password, confirmPassword });
        changeMode('login');
        Alert.alert('Password updated', result.message);
      }
    } catch (err) {
      Alert.alert('Password recovery', err.response?.data?.message || 'Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  const handleLogin = async () => {
    if (!identifier || !password) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    setLoading(true);
    try {
      await signIn({ identifier, password, role });
    } catch (error) {
      Alert.alert('Unable to sign in', error.response?.data?.message || 'Check your phone number or email, password, and API connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContainer}>
        <View style={styles.logoContainer}>
          <View style={styles.logoPlaceholder}>
            <Text style={styles.logoText}>PA</Text>
          </View>
          <Text style={styles.appName}>PoshanAI</Text>
          <Text style={styles.tagline}>Child Health & Nutrition Management</Text>
        </View>

        <View style={styles.formContainer}>
          {mode !== 'login' ? <>
            <Text style={styles.label}>Registered email</Text>
            <TextInput style={styles.input} keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
              editable={!loading && mode === 'forgot'} value={identifier} onChangeText={setIdentifier} placeholder="Email address" />
            {mode === 'reset' && <>
              <Text style={styles.label}>Verification code (valid for 10 minutes)</Text>
              <TextInput style={styles.input} keyboardType="number-pad" maxLength={6} value={code}
                onChangeText={setCode} placeholder="6-digit code" />
              <Text style={styles.label}>New password</Text>
              <TextInput style={styles.input} secureTextEntry autoCapitalize="none" value={password}
                onChangeText={setPassword} placeholder="At least 8 characters" />
              <Text style={styles.label}>Confirm new password</Text>
              <TextInput style={styles.input} secureTextEntry autoCapitalize="none" value={confirmPassword}
                onChangeText={setConfirmPassword} placeholder="Repeat password" />
            </>}
            <TouchableOpacity style={styles.loginButton} disabled={loading} onPress={recover}>
              <Text style={styles.loginButtonText}>{loading ? 'Please wait...' : mode === 'forgot' ? 'Send verification code' : 'Reset password'}</Text>
            </TouchableOpacity>
            {mode === 'reset' && <TouchableOpacity style={styles.forgotPassword} disabled={loading} onPress={() => changeMode('forgot')}>
              <Text style={styles.forgotPasswordText}>Change email or resend after 60 seconds</Text>
            </TouchableOpacity>}
            <TouchableOpacity style={styles.forgotPassword} disabled={loading} onPress={() => changeMode('login')}>
              <Text style={styles.forgotPasswordText}>Back to login</Text>
            </TouchableOpacity>
          </> : <>
          <Text style={styles.label}>Phone Number or Email</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter phone number or email"
            value={identifier}
            onChangeText={setIdentifier}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordField}>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              placeholder="Enter password"
              value={password}
              onChangeText={setPassword}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry={!visible}
            />
            <TouchableOpacity
              style={styles.passwordToggle}
              accessibilityRole="button"
              accessibilityLabel={visible ? 'Hide password' : 'Show password'}
              onPress={() => setVisible(current => !current)}
            >
              <Icon name={visible ? 'visibility-off' : 'visibility'} size={22} color="#1d3858" />
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Role</Text>
          <View style={styles.roleContainer}>
            {['worker', 'supervisor', 'parent'].map((r) => (
              <TouchableOpacity
                key={r}
                style={[
                  styles.roleButton,
                  role === r && styles.roleButtonActive
                ]}
                onPress={() => setRole(r)}
              >
                <Text style={[
                  styles.roleText,
                  role === r && styles.roleTextActive
                ]}>
                  {r.charAt(0).toUpperCase() + r.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity onPress={() => setRole('other_beneficiary')}
            style={[styles.roleButton, { marginTop: 8, flex: 0 }, role === 'other_beneficiary' && styles.roleButtonActive]}>
            <Text style={[styles.roleText, role === 'other_beneficiary' && styles.roleTextActive]}>Other Beneficiary</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.loginButton, loading && styles.loginButtonDisabled]}
            onPress={handleLogin}
            disabled={loading}
          >
            <Text style={styles.loginButtonText}>
              {loading ? 'Logging in...' : 'Login'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.forgotPassword} disabled={loading} onPress={() => changeMode('forgot')}>
            <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.forgotPassword} disabled={loading} onPress={() => navigation.navigate('Other Beneficiary registration')}>
            <Text style={styles.forgotPasswordText}>Register as Other Beneficiary</Text>
          </TouchableOpacity>
          </>}
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Powered by PoshanAI</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#2c3e50',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },
  logoText: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#fff',
  },
  appName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 5,
  },
  tagline: {
    fontSize: 14,
    color: '#7f8c8d',
    textAlign: 'center',
  },
  formContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#34495e',
    marginBottom: 8,
    marginTop: 15,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#f8f9fa',
  },
  passwordField: { justifyContent: 'center' },
  passwordInput: { paddingRight: 72 },
  passwordToggle: { position: 'absolute', right: 0, padding: 14 },
  roleContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  roleButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    alignItems: 'center',
    marginHorizontal: 4,
  },
  roleButtonActive: {
    backgroundColor: '#2c3e50',
    borderColor: '#2c3e50',
  },
  roleText: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  roleTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  loginButton: {
    backgroundColor: '#3498db',
    borderRadius: 8,
    padding: 15,
    alignItems: 'center',
    marginTop: 25,
  },
  loginButtonDisabled: {
    backgroundColor: '#95a5a6',
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  forgotPassword: {
    alignItems: 'center',
    marginTop: 15,
  },
  forgotPasswordText: {
    color: '#3498db',
    fontSize: 14,
  },
  footer: {
    alignItems: 'center',
    marginTop: 30,
  },
  footerText: {
    color: '#95a5a6',
    fontSize: 12,
  },
});

export default LoginScreen;
