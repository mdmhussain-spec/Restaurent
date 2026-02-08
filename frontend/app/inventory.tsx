import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import AppHeader from './components/AppHeader';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function InventoryScreen() {
  const [items, setItems] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState({
    item_name: '',
    quantity_added: '',
    cost_per_unit: '',
    unit: 'pieces',
  });
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) {
        router.replace('/');
        return;
      }

      // Fetch items
      const itemsResponse = await fetch(`${BACKEND_URL}/api/items`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const itemsData = await itemsResponse.json();
      setItems(itemsData);

      // Fetch transactions
      const transResponse = await fetch(`${BACKEND_URL}/api/inventory/transactions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const transData = await transResponse.json();
      setTransactions(transData);
    } catch (error) {
      console.error('Error fetching data:', error);
      Alert.alert('Error', 'Failed to load inventory data');
    } finally {
      setLoading(false);
    }
  };

  const handleAddInventory = async () => {
    if (!formData.item_name.trim() || !formData.quantity_added || !formData.cost_per_unit) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }

    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await fetch(`${BACKEND_URL}/api/inventory/add`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          item_name: formData.item_name.trim(),
          quantity_added: parseFloat(formData.quantity_added),
          cost_per_unit: parseFloat(formData.cost_per_unit),
          unit: formData.unit,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        Alert.alert('Error', error.detail || 'Failed to add inventory');
        return;
      }

      Alert.alert('Success', 'Inventory added successfully');
      setFormData({ item_name: '', quantity_added: '', cost_per_unit: '', unit: 'pieces' });
      setShowAddForm(false);
      fetchData();
    } catch (error) {
      console.error('Error adding inventory:', error);
      Alert.alert('Error', 'Failed to add inventory');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <AppHeader />
      <ScrollView style={styles.scrollContainer}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Inventory Management</Text>
        </View>

        <View style={styles.content}>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setShowAddForm(!showAddForm)}
          >
            <Text style={styles.addButtonText}>
              {showAddForm ? 'Cancel' : '+ Add Inventory'}
            </Text>
          </TouchableOpacity>

          {showAddForm && (
            <View style={styles.form}>
              <Text style={styles.formTitle}>Add Inventory</Text>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Item Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g., Burger (Classic)"
                  value={formData.item_name}
                  onChangeText={(text) => setFormData({ ...formData, item_name: text })}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Unit</Text>
                <View style={styles.unitButtons}>
                  {['pieces', 'box', 'kg', 'liters'].map((unit) => (
                    <TouchableOpacity
                      key={unit}
                      style={[
                        styles.unitButton,
                        formData.unit === unit && styles.unitButtonActive,
                      ]}
                      onPress={() => setFormData({ ...formData, unit })}
                    >
                      <Text
                        style={[
                          styles.unitButtonText,
                          formData.unit === unit && styles.unitButtonTextActive,
                        ]}
                      >
                        {unit}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Quantity Added</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0"
                  keyboardType="numeric"
                  value={formData.quantity_added}
                  onChangeText={(text) => setFormData({ ...formData, quantity_added: text })}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Cost Per Unit (RM)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0.00"
                  keyboardType="numeric"
                  value={formData.cost_per_unit}
                  onChangeText={(text) => setFormData({ ...formData, cost_per_unit: text })}
                />
              </View>

              <TouchableOpacity
                style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
                onPress={handleAddInventory}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>Add Inventory</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Current Stock</Text>
            {items.length === 0 ? (
              <Text style={styles.emptyText}>No items in inventory</Text>
            ) : (
              items.map((item, index) => (
                <View key={index} style={styles.itemCard}>
                  <View style={styles.itemHeader}>
                    <Text style={styles.itemName}>{item.item_name}</Text>
                    <View style={styles.quantityBadge}>
                      <Text style={styles.itemQuantity}>
                        {item.current_quantity} {item.unit}
                      </Text>
                    </View>
                  </View>
                  {item.current_quantity <= 5 && (
                    <Text style={styles.lowStockWarning}>⚠️ Low Stock</Text>
                  )}
                </View>
              ))
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            {transactions.length === 0 ? (
              <Text style={styles.emptyText}>No transactions yet</Text>
            ) : (
              transactions.slice(0, 10).map((trans, index) => (
                <View key={index} style={styles.transCard}>
                  <View style={styles.transHeader}>
                    <Text style={styles.transItem}>{trans.item_name}</Text>
                    <Text style={styles.transAmount}>+{trans.quantity_added}</Text>
                  </View>
                  <View style={styles.transDetails}>
                    <Text style={styles.transDetailText}>
                      RM {trans.cost_per_unit.toFixed(2)} per unit
                    </Text>
                    <Text style={styles.transDetailText}>
                      {new Date(trans.date_time).toLocaleDateString()}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#fff',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  backButton: {
    marginBottom: 8,
  },
  backText: {
    fontSize: 16,
    color: '#4CAF50',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  content: {
    padding: 16,
  },
  addButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  form: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 16,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#2c3e50',
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  unitButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  unitButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#e9ecef',
    alignItems: 'center',
  },
  unitButtonActive: {
    backgroundColor: '#4CAF50',
    borderColor: '#4CAF50',
  },
  unitButtonText: {
    fontSize: 14,
    color: '#2c3e50',
  },
  unitButtonTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonDisabled: {
    backgroundColor: '#95a5a6',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: '#7f8c8d',
    fontSize: 14,
    padding: 20,
  },
  itemCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
  },
  itemQuantity: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  quantityBadge: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  lowStockWarning: {
    color: '#e74c3c',
    fontSize: 12,
    marginTop: 8,
    fontWeight: '600',
  },
  transCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  transHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  transItem: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
  },
  transAmount: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  transDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  transDetailText: {
    fontSize: 12,
    color: '#7f8c8d',
  },
});
