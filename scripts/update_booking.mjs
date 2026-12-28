import fs from 'fs';

let content = fs.readFileSync('src/pages/public/BookingPage.tsx', 'utf8');

content = content.replace(
  /await createAppointment\(\{[\s\S]*?\}\);\s*toast\(\{\s*title: "Consultation Booked!",\s*description: "Check your email for confirmation details\.",\s*\}\);/,
  `const res = await createAppointment({
        appointmentType: formData.appointmentType,
        applicationType: formData.applicationType,
        uscisFormCode: formData.uscisForm || undefined,
        dateTime,
        clientNote: formData.notes || undefined,
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        consultationFee: fees.consultationFee || 150,
        consultationType: "VIDEO",
        paymentComplete: true,
      });

      const refNum = (res as any)?.data?.appointment?.reference_number || "";
      toast({
        title: "Consultation Confirmed!",
        description: refNum ? \`Reference #\${refNum}. Check your email for meeting link details.\` : "Check your email for confirmation details.",
      });`
);

fs.writeFileSync('src/pages/public/BookingPage.tsx', content, 'utf8');
console.log('BookingPage.tsx updated successfully');

