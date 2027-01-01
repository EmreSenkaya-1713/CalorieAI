export const Alert = {
  alert(title, message = '', buttons) {
    if (typeof window === 'undefined') return;
    const text = [title, message].filter(Boolean).join(' · ');
    if (buttons?.length) {
      const confirmButton = buttons.find((button) => button.style !== 'cancel');
      const cancelButton = buttons.find((button) => button.style === 'cancel');
      if (window.confirm(text)) confirmButton?.onPress?.();
      else cancelButton?.onPress?.();
    } else {
      window.alert(text);
    }
  },
};
