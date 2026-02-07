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
  Modal,
  Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function SalesScreen() {
  const [items, setItems] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedItem, setSelectedItem] = useState('');
  const [selectedItemData, setSelectedItemData] = useState<any>(null);
  const [formData, setFormData, setFormData] = useState({
    quantity_sold: '',
    price: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [qrCodeData, setQRCodeData] = useState<string | null>(null);
  const [currentSaleTotal, setCurrentSaleTotal] = useState(0);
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
      const transResponse = await fetch(`${BACKEND_URL}/api/sales/transactions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const transData = await transResponse.json();
      setTransactions(transData);
    } catch (error) {
      console.error('Error fetching data:', error);
      Alert.alert('Error', 'Failed to load sales data');
    } finally {
      setLoading(false);
    }
  };

  const handleItemSelect = async (itemName: string) => {
    setSelectedItem(itemName);
    
    // Find the item data
    const item = items.find(i => i.item_name === itemName);
    setSelectedItemData(item);
    
    // Fetch average cost for the item
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await fetch(
        `${BACKEND_URL}/api/items/${encodeURIComponent(itemName)}/average-cost`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json();
      
      // Auto-populate the price field with average cost
      setFormData({
        ...formData,
        price: data.average_cost.toString(),
      });
    } catch (error) {
      console.error('Error fetching average cost:', error);
    }
  };

  const handleAddSale = async () => {
    if (!selectedItem || !formData.quantity_sold || !formData.price) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }

    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await fetch(`${BACKEND_URL}/api/sales/add`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          item_name: selectedItem,
          quantity_sold: parseFloat(formData.quantity_sold),
          price: parseFloat(formData.price),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        Alert.alert('Error', data.detail || 'Failed to record sale');
        return;
      }

      Alert.alert('Success', 'Sale recorded successfully');
      setSelectedItem('');
      setFormData({ quantity_sold: '', price: '' });
      setShowAddForm(false);
      fetchData();
    } catch (error) {
      console.error('Error adding sale:', error);
      Alert.alert('Error', 'Failed to record sale');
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
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Sales Management</Text>
        </View>

        <View style={styles.content}>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setShowAddForm(!showAddForm)}
          >
            <Text style={styles.addButtonText}>
              {showAddForm ? 'Cancel' : '+ Record Sale'}
            </Text>
          </TouchableOpacity>

          {showAddForm && (
            <View style={styles.form}>
              <Text style={styles.formTitle}>Record Sale</Text>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Select Item</Text>
                <ScrollView horizontal style={styles.itemSelector}>
                  {items.map((item, index) => (
                    <TouchableOpacity
                      key={index}
                      style={[
                        styles.itemButton,
                        selectedItem === item.item_name && styles.itemButtonActive,
                      ]}
                      onPress={() => handleItemSelect(item.item_name)}
                    >
                      <Text
                        style={[
                          styles.itemButtonText,
                          selectedItem === item.item_name && styles.itemButtonTextActive,
                        ]}
                      >
                        {item.item_name}
                      </Text>
                      <Text style={styles.itemStock}>
                        {item.current_quantity} {item.unit}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Quantity Sold</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0"
                  keyboardType="numeric"
                  value={formData.quantity_sold}
                  onChangeText={(text) => setFormData({ ...formData, quantity_sold: text })}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Price Per Unit (Purchase Cost - $)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0.00"
                  keyboardType="numeric"
                  value={formData.price}
                  onChangeText={(text) => setFormData({ ...formData, price: text })}
                />
                <Text style={styles.priceHint}>Auto-filled with average purchase cost</Text>
              </View>

              <View style={styles.totalContainer}>
                <View>
                  <Text style={styles.totalLabel}>Sale Total:</Text>
                  <Text style={styles.totalCalculation}>
                    {formData.quantity_sold || '0'} units × ${formData.price || '0'}
                  </Text>
                </View>
                <Text style={styles.totalValue}>
                  $
                  {(parseFloat(formData.quantity_sold || '0') * parseFloat(formData.price || '0')).toFixed(2)}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
                onPress={handleAddSale}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>Record Sale</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Today's Sales</Text>
            {transactions.length === 0 ? (
              <Text style={styles.emptyText}>No sales today</Text>
            ) : (
              transactions
                .filter((trans) => {
                  const today = new Date();
                  const transDate = new Date(trans.date_time);
                  return (
                    today.toDateString() === transDate.toDateString()
                  );
                })
                .slice(0, 10)
                .map((trans, index) => (
                  <View key={index} style={styles.transCard}>
                    <View style={styles.transHeader}>
                      <Text style={styles.transItem}>{trans.item_name}</Text>
                      <Text style={styles.transAmount}>${trans.total_amount.toFixed(2)}</Text>
                    </View>
                    <View style={styles.transDetails}>
                      <Text style={styles.transDetailText}>
                        {trans.quantity_sold} × ${trans.price.toFixed(2)}
                      </Text>
                      <Text style={styles.transDetailText}>
                        {new Date(trans.date_time).toLocaleTimeString()}
                      </Text>
                    </View>
                  </View>
                ))
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>All Recent Sales</Text>
            {transactions.slice(0, 20).map((trans, index) => (
              <View key={index} style={styles.transCard}>
                <View style={styles.transHeader}>
                  <Text style={styles.transItem}>{trans.item_name}</Text>
                  <Text style={styles.transAmount}>${trans.total_amount.toFixed(2)}</Text>
                </View>
                <View style={styles.transDetails}>
                  <Text style={styles.transDetailText}>
                    {trans.quantity_sold} × ${trans.price.toFixed(2)}
                  </Text>
                  <Text style={styles.transDetailText}>
                    {new Date(trans.date_time).toLocaleDateString()}
                  </Text>
                </View>
              </View>
            ))}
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
  itemSelector: {
    flexDirection: 'row',
  },
  itemButton: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#e9ecef',
    marginRight: 8,
    minWidth: 120,
  },
  itemButtonActive: {
    backgroundColor: '#4CAF50',
    borderColor: '#4CAF50',
  },
  itemButtonText: {
    fontSize: 14,
    color: '#2c3e50',
    fontWeight: '600',
    marginBottom: 4,
  },
  itemButtonTextActive: {
    color: '#fff',
  },
  itemStock: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  totalContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#e8f5e9',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 4,
  },
  totalCalculation: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  totalValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  priceHint: {
    fontSize: 11,
    color: '#7f8c8d',
    marginTop: 4,
    fontStyle: 'italic',
  },
  submitButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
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
