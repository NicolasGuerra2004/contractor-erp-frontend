/// <reference types="vite/client" />

import axios from 'axios';

export const erpApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

erpApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('erp_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});