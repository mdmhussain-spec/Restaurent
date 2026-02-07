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
  const [quantitySold, setQuantitySold] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [qrCodeData, setQRCodeData] = useState<string | null>(null);
  const [currentSaleTotal, setCurrentSaleTotal] = useState(0);
  const router = useRouter();

  useEffect(() => {
    fetchData();
    fetchQRCode();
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

  const fetchQRCode = async () => {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await fetch(`${BACKEND_URL}/api/payment/qr-code`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.ok) {
        const data = await response.json();
        console.log('QR Code fetched successfully');
        setQRCodeData(data.qr_code_base64);
      } else {
        console.log('QR Code not found in database');
      }
    } catch (error) {
      console.log('Error fetching QR code:', error);
    }
  };

  const handleItemSelect = async (itemName: string) => {
    setSelectedItem(itemName);
    
    // Find the item data
    const item = items.find(i => i.item_name === itemName);
    setSelectedItemData(item);
    
    // Fetch average cost for the item and set as price
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await fetch(
        `${BACKEND_URL}/api/items/${encodeURIComponent(itemName)}/average-cost`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json();
      
      // Set the unit price (read-only)
      setUnitPrice(data.average_cost.toString());
    } catch (error) {
      console.error('Error fetching average cost:', error);
      setUnitPrice('0');
    }
  };

  const calculateTotal = () => {
    const qty = parseFloat(quantitySold || '0');
    const price = parseFloat(unitPrice || '0');
    return (qty * price).toFixed(2);
  };

  const handleShowQRCode = () => {
    if (!qrCodeData) {
      Alert.alert(
        'No QR Code',
        'Please upload a payment QR code in Settings first.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Go to Settings', onPress: () => router.push('/settings') },
        ]
      );
      return;
    }

    const total = calculateTotal();
    setCurrentSaleTotal(parseFloat(total));
    setShowQRModal(true);
  };

  const handleAddSale = async () => {
    if (!selectedItem || !quantitySold || !unitPrice) {
      Alert.alert('Error', 'Please select an item and enter quantity');
      return;
    }

    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      
      console.log('Recording sale:', {
        item: selectedItem,
        quantity: quantitySold,
        price: unitPrice,
        backend: BACKEND_URL
      });
      
      const response = await fetch(`${BACKEND_URL}/api/sales/add`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          item_name: selectedItem,
          quantity_sold: parseFloat(quantitySold),
          price: parseFloat(unitPrice),
        }),
      });

      console.log('Response status:', response.status);
      const data = await response.json();
      console.log('Response data:', data);

      if (!response.ok) {
        setSubmitting(false); // Reset submitting state before showing error
        Alert.alert('Error', data.detail || 'Failed to record sale');
        return;
      }

      // Calculate and set the total for QR code
      const total = parseFloat(calculateTotal());
      setCurrentSaleTotal(total);
      
      console.log('Sale recorded successfully');
      console.log('QR Code available:', qrCodeData ? 'Yes' : 'No');

      // Show QR code automatically after successful sale
      if (qrCodeData) {
        console.log('Opening QR code modal...');
        setShowQRModal(true);
      } else {
        console.log('No QR code found, showing alert');
        Alert.alert(
          'Sale Recorded',
          'Sale recorded successfully! Upload a payment QR code in Settings to show it to customers.',
          [{ text: 'OK' }]
        );
      }

      // Reset form after short delay (to show QR code first if available)
      setTimeout(() => {
        setSelectedItem('');
        setSelectedItemData(null);
        setQuantitySold('');
        setUnitPrice('');
        setShowAddForm(false);
        fetchData();
      }, 500);
      
      setSubmitting(false); // Reset submitting state after success
    } catch (error) {
      console.error('Error adding sale:', error);
      setSubmitting(false); // Reset submitting state on error
      Alert.alert('Error', 'Failed to connect to server. Please check your connection.');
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

              {selectedItem && (
                <>
                  <View style={styles.priceDisplay}>
                    <Text style={styles.priceLabel}>Unit Price (Purchase Cost):</Text>
                    <Text style={styles.priceValue}>${unitPrice}</Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Quantity Sold</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Enter quantity"
                      keyboardType="numeric"
                      value={quantitySold}
                      onChangeText={setQuantitySold}
                    />
                  </View>

                  <View style={styles.totalContainer}>
                    <View>
                      <Text style={styles.totalLabel}>Sale Total:</Text>
                      <Text style={styles.totalCalculation}>
                        {quantitySold || '0'} units × ${unitPrice || '0'}
                      </Text>
                    </View>
                    <Text style={styles.totalValue}>${calculateTotal()}</Text>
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
                </>
              )}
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
                  return today.toDateString() === transDate.toDateString();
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
        </View>
      </ScrollView>

      {/* QR Code Modal */}
      <Modal
        visible={showQRModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowQRModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Scan to Pay</Text>
            <Text style={styles.modalAmount}>${currentSaleTotal.toFixed(2)}</Text>
            
            {qrCodeData && (
              <Image
                source={{ uri: `data:image/png;base64,${qrCodeData}` }}
                style={styles.qrCodeImage}
                resizeMode="contain"
              />
            )}

            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowQRModal(false)}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  priceDisplay: {
    backgroundColor: '#e8f5e9',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2c3e50',
  },
  priceValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#4CAF50',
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
  qrButton: {
    backgroundColor: '#2196F3',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  qrButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    width: '90%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 8,
  },
  modalAmount: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginBottom: 24,
  },
  qrCodeImage: {
    width: 250,
    height: 250,
    marginBottom: 24,
  },
  closeButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 8,
    padding: 16,
    width: '100%',
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
