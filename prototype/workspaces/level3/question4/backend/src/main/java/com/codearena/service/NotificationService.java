package com.codearena.service;

// BUG: Missing @Service stereotype annotation causes Spring BeanCreationException!
public class NotificationService {
    public String dispatch(String recipient, String message) {
        return "Dispatched to " + recipient + ": " + message;
    }
}